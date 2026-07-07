import { useEffect, useState, useCallback } from "react";
import { api } from "./api.js";
import RoutePath from "./components/RoutePath.jsx";
import EmailList from "./components/EmailList.jsx";
import EmailDetail from "./components/EmailDetail.jsx";

export default function App() {
  const [emails, setEmails] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const loadList = useCallback(async () => {
    setListLoading(true);
    try {
      const data = await api.listEmails();
      setEmails(data.messages);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  async function selectEmail(id) {
    setSelectedId(id);
    setDetailLoading(true);
    try {
      const data = await api.getEmail(id);
      setSelectedEmail(data);
      // Reflect the "read" state locally without a full refetch.
      setEmails((prev) => prev.map((e) => (e.id === id ? { ...e, unread: false } : e)));
    } catch (err) {
      setError(err.message);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleDelete(id) {
    try {
      await api.deleteEmail(id);
      setEmails((prev) => prev.filter((e) => e.id !== id));
      if (selectedId === id) {
        setSelectedId(null);
        setSelectedEmail(null);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReply(id, text) {
    setSending(true);
    try {
      await api.reply(id, { text });
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  const unreadCount = emails.filter((e) => e.unread).length;

  return (
    <div className="h-screen flex flex-col">
      <RoutePath unreadCount={unreadCount} />

      {error && (
        <div className="bg-red-500/10 border-b border-red-500/30 text-red-300 text-sm px-6 py-2 font-mono">
          {error}
        </div>
      )}

      <div className="flex-1 flex min-h-0">
        <aside className="w-85 shrink-0 border-r border-line flex flex-col min-h-0">
          <EmailList
            emails={emails}
            selectedId={selectedId}
            onSelect={selectEmail}
            loading={listLoading}
          />
        </aside>

        <main className="flex-1 min-h-0">
          <EmailDetail
            email={selectedEmail}
            loading={detailLoading}
            onDelete={handleDelete}
            onReply={handleReply}
            sending={sending}
          />
        </main>
      </div>
    </div>
  );
}