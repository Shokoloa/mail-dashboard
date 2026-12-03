import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import Sidebar, { MobileNav } from "./components/Sidebar.jsx";
import EmailList from "./components/EmailList.jsx";
import EmailDetail from "./components/EmailDetail.jsx";
import Toaster, { useToasts } from "./components/Toaster.jsx";
import Compose from "./components/Compose.jsx";
import { senderName } from "./utils/format.js";

const POLL_MS = 60_000;

export default function Mailbox({ contactAddress, onLogout }) {
    const [folder, setFolder] = useState("inbox");
    const [query, setQuery] = useState("");
    const [debouncedQuery, setDebouncedQuery] = useState("");
    const [emails, setEmails] = useState([]);
    const [nextPageToken, setNextPageToken] = useState(null);
    const [listLoading, setListLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedId, setSelectedId] = useState(null);
    const [selectedEmail, setSelectedEmail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [sending, setSending] = useState(false);
    const [unread, setUnread] = useState(0);
    const [drafts, setDrafts] = useState({});
    const [replyNonce, setReplyNonce] = useState(0);
    const [threadVersion, setThreadVersion] = useState(0);
    const [composing, setComposing] = useState(false);
    const { toasts, push, dismiss } = useToasts();

    const searchRef = useRef(null);
    const listRequest = useRef(0); // ignores responses of outdated list requests
    const selectedRef = useRef(null);
    const emailsRef = useRef(emails);
    emailsRef.current = emails;
    selectedRef.current = selectedId;

    useEffect(() => {
        const t = setTimeout(() => setDebouncedQuery(query.trim()), 350);
        return () => clearTimeout(t);
    }, [query]);

    // mode: "load" (skeleton) | "refresh" (manual, spinner) | "poll" (silent, merges new mail)
    const loadList = useCallback(
        async (mode = "load") => {
            const requestId = ++listRequest.current;
            if (mode === "load") setListLoading(true);
            if (mode === "refresh") setRefreshing(true);
            try {
                const [data, stats] = await Promise.all([
                    api.listEmails({ folder, q: debouncedQuery }),
                    api.stats().catch(() => null),
                ]);
                if (requestId !== listRequest.current) return;

                const previous = emailsRef.current;
                if (mode === "poll") {
                    const known = new Set(previous.map((e) => e.id));
                    const incoming = data.messages.filter((e) => !known.has(e.id) && e.unread);
                    if (previous.length && incoming.length) {
                        push("info", incoming.length === 1 ? `Nouveau message de ${senderName(incoming[0].from)}` : `${incoming.length} nouveaux messages`);
                    }
                    // Keep older pages the user already loaded below the fresh first page.
                    const fresh = new Set(data.messages.map((e) => e.id));
                    setEmails([...data.messages, ...previous.slice(data.messages.length).filter((e) => !fresh.has(e.id))]);
                    if (previous.length <= data.messages.length) setNextPageToken(data.nextPageToken);
                } else {
                    setEmails(data.messages);
                    setNextPageToken(data.nextPageToken);
                }
                if (stats) setUnread(stats.unread);
            } catch (err) {
                if (mode !== "poll") push("error", err.message);
            } finally {
                if (requestId === listRequest.current) {
                    setListLoading(false);
                    setRefreshing(false);
                }
            }
        },
        [folder, debouncedQuery, push]
    );

    useEffect(() => {
        loadList("load");
    }, [loadList]);

    useEffect(() => {
        const t = setInterval(() => document.visibilityState === "visible" && loadList("poll"), POLL_MS);
        return () => clearInterval(t);
    }, [loadList]);

    useEffect(() => {
        document.title = unread > 0 ? `(${unread > 99 ? "99+" : unread}) Mail` : "Mail";
    }, [unread]);

    function changeFolder(next) {
        if (next === folder) return;
        setFolder(next);
        setSelectedId(null);
        setSelectedEmail(null);
    }

    async function loadMore() {
        if (!nextPageToken || loadingMore) return;
        setLoadingMore(true);
        try {
            const data = await api.listEmails({ folder, q: debouncedQuery, pageToken: nextPageToken });
            setEmails((prev) => [...prev, ...data.messages.filter((m) => !prev.some((p) => p.id === m.id))]);
            setNextPageToken(data.nextPageToken);
        } catch (err) {
            push("error", err.message);
        } finally {
            setLoadingMore(false);
        }
    }

    const selectEmail = useCallback(async (id) => {
        selectedRef.current = id;
        setSelectedId(id);
        setSelectedEmail((prev) => (prev?.id === id ? prev : null));
        setDetailLoading(true);
        try {
            const data = await api.getEmail(id);
            if (selectedRef.current !== id) return;
            setSelectedEmail(data);
            // Opening a message marks it as read: mirror that locally.
            if (data.wasUnread) {
                setEmails((prev) => prev.map((e) => (e.id === id ? { ...e, unread: false } : e)));
                setUnread((n) => Math.max(0, n - 1));
            }
        } catch (err) {
            if (selectedRef.current === id) push("error", err.message);
        } finally {
            if (selectedRef.current === id) setDetailLoading(false);
        }
    }, [push]);

    // Apply a change to the list row and the open message at once.
    function patchLocal(id, patch) {
        setEmails((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
        setSelectedEmail((prev) => (prev?.id === id ? { ...prev, ...patch } : prev));
    }

    async function toggleStar(id) {
        const current = selectedEmail?.id === id ? selectedEmail : emails.find((e) => e.id === id);
        if (!current) return;
        const starred = !current.starred;
        patchLocal(id, { starred });
        try {
            await api.patchEmail(id, { starred });
            if (folder === "starred" && !starred) setEmails((prev) => prev.filter((e) => e.id !== id));
        } catch (err) {
            patchLocal(id, { starred: !starred });
            push("error", err.message);
        }
    }

    async function toggleUnread(id) {
        const current = selectedEmail?.id === id ? selectedEmail : emails.find((e) => e.id === id);
        if (!current) return;
        const nextUnread = !current.unread;
        patchLocal(id, { unread: nextUnread });
        setUnread((n) => Math.max(0, n + (nextUnread ? 1 : -1)));
        try {
            await api.patchEmail(id, { unread: nextUnread });
        } catch (err) {
            patchLocal(id, { unread: !nextUnread });
            setUnread((n) => Math.max(0, n + (nextUnread ? -1 : 1)));
            push("error", err.message);
        }
    }

    function removeFromList(id) {
        setEmails((prev) => prev.filter((e) => e.id !== id));
        if (selectedRef.current === id) {
            setSelectedId(null);
            setSelectedEmail(null);
        }
    }

    async function restore(id, { silent = false } = {}) {
        try {
            await api.patchEmail(id, { trashed: false });
            if (folder === "trash") removeFromList(id);
            else loadList("poll");
            if (!silent) push("success", "Message restauré");
        } catch (err) {
            push("error", err.message);
        }
    }

    async function notSpam(id) {
        try {
            await api.patchEmail(id, { spam: false });
            patchLocal(id, { spam: false });
            push("success", "Message sorti des spams");
        } catch (err) {
            push("error", err.message);
        }
    }

    async function handleDelete(id) {
        try {
            await api.deleteEmail(id);
            removeFromList(id);
            push("success", "Message déplacé dans la corbeille", { action: { label: "Annuler", onClick: () => restore(id, { silent: true }) } });
        } catch (err) {
            push("error", err.message);
        }
    }

    async function handleReply(id, text, { quote, attachments }) {
        setSending(true);
        try {
            await api.reply(id, { text, quote, attachments });
            setDrafts((d) => ({ ...d, [id]: "" }));
            setThreadVersion((v) => v + 1);
            push("success", "Réponse envoyée");
            return true;
        } catch (err) {
            push("error", err.message);
            return false;
        } finally {
            setSending(false);
        }
    }

    async function handleCompose(body) {
        setSending(true);
        try {
            await api.send(body);
            push("success", "Message envoyé");
            return true;
        } catch (err) {
            push("error", err.message);
            return false;
        } finally {
            setSending(false);
        }
    }

    // Keyboard shortcuts (ignored while typing in a field).
    const onKey = useRef();
    onKey.current = (e) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const t = e.target;
        if (t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;

        const index = emails.findIndex((m) => m.id === selectedId);
        const open = selectedEmail && selectedEmail.id === selectedId;
        switch (e.key) {
            case "j":
                if (emails.length) selectEmail(emails[Math.min(index + 1, emails.length - 1)].id);
                break;
            case "k":
                if (emails.length && index > 0) selectEmail(emails[index - 1].id);
                break;
            case "c":
                e.preventDefault();
                setComposing(true);
                break;
            case "r":
                if (open && !selectedEmail.trashed) {
                    e.preventDefault();
                    setReplyNonce((n) => n + 1);
                }
                break;
            case "s":
                if (open) toggleStar(selectedId);
                break;
            case "u":
                if (open) toggleUnread(selectedId);
                break;
            case "#":
            case "Delete":
                if (open && !selectedEmail.trashed) handleDelete(selectedId);
                break;
            case "/":
                e.preventDefault();
                searchRef.current?.focus();
                break;
            case "Escape":
                setSelectedId(null);
                setSelectedEmail(null);
                break;
        }
    };
    useEffect(() => {
        const handler = (e) => onKey.current(e);
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, []);

    return (
        <div className="h-dvh flex flex-col md:flex-row">
            <MobileNav folder={folder} onFolder={changeFolder} unread={unread} onLogout={onLogout} onCompose={() => setComposing(true)} />
            <Sidebar folder={folder} onFolder={changeFolder} unread={unread} contactAddress={contactAddress} onLogout={onLogout} onCompose={() => setComposing(true)} />

            <section
                className={`${selectedId ? "hidden md:flex" : "flex"} flex-1 md:flex-none w-full md:w-88 lg:w-96 shrink-0 flex-col min-h-0 border-r border-line`}
            >
                <EmailList
                    emails={emails}
                    selectedId={selectedId}
                    onSelect={selectEmail}
                    loading={listLoading}
                    loadingMore={loadingMore}
                    hasMore={Boolean(nextPageToken)}
                    onLoadMore={loadMore}
                    folder={folder}
                    query={query}
                    onQuery={setQuery}
                    onRefresh={() => loadList("refresh")}
                    refreshing={refreshing}
                    searchRef={searchRef}
                />
            </section>

            <main className={`${selectedId ? "flex" : "hidden md:flex"} flex-1 min-w-0 min-h-0 flex-col`}>
                <EmailDetail
                    email={selectedId ? selectedEmail : null}
                    loading={detailLoading}
                    onBack={() => {
                        setSelectedId(null);
                        setSelectedEmail(null);
                    }}
                    onDelete={handleDelete}
                    onRestore={restore}
                    onToggleStar={toggleStar}
                    onToggleUnread={toggleUnread}
                    onNotSpam={notSpam}
                    threadVersion={threadVersion}
                    onReply={(text, opts) => handleReply(selectedEmail.id, text, opts)}
                    sending={sending}
                    draft={drafts[selectedEmail?.id] || ""}
                    onDraft={(text) => setDrafts((d) => ({ ...d, [selectedEmail.id]: text }))}
                    replyNonce={replyNonce}
                />
            </main>

            {composing && <Compose from={contactAddress} sending={sending} onSend={handleCompose} onClose={() => setComposing(false)} />}

            <Toaster toasts={toasts} onDismiss={dismiss} />
        </div>
    );
}