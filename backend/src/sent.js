import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Replies go out through Resend, so Gmail never sees them: they are kept here to rebuild conversations.
const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "sent.json");

async function readAll() {
    try {
        return JSON.parse(await fs.readFile(FILE, "utf-8"));
    } catch {
        return [];
    }
}

let queue = Promise.resolve(); // serialises writes so two quick replies can't overwrite each other

export function saveSent(entry) {
    queue = queue.then(async () => {
        const all = await readAll();
        all.push(entry);
        await fs.mkdir(path.dirname(FILE), { recursive: true });
        await fs.writeFile(`${FILE}.tmp`, JSON.stringify(all.slice(-2000)));
        await fs.rename(`${FILE}.tmp`, FILE);
    });
    return queue;
}

export async function listSent(threadId) {
    return (await readAll()).filter((e) => e.threadId === threadId);
}