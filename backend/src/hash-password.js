// Run with `npm run hash-password` and paste the output line into backend/.env
import crypto from "node:crypto";
import readline from "node:readline";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt);
const N = 32768;
const r = 8;
const p = 3;
const KEYLEN = 64;

function askHidden(question) {
    return new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
        rl._writeToOutput = (str) => {
            if (str.includes(question)) process.stdout.write(str);
        };
        rl.question(question, (answer) => {
            rl.close();
            process.stdout.write("\n");
            resolve(answer);
        });
    });
}

const password = process.argv[2] || (await askHidden("Mot de passe (8 caractères min.) : "));

if (password.length < 8) {
    console.error("Mot de passe trop court : 8 caractères minimum.");
    process.exit(1);
}

if (!process.argv[2]) {
    const confirm = await askHidden("Confirme le mot de passe : ");
    if (confirm !== password) {
        console.error("Les mots de passe ne correspondent pas.");
        process.exit(1);
    }
}

const salt = crypto.randomBytes(16);
const hash = await scrypt(password, salt, KEYLEN, { N, r, p, maxmem: 256 * 1024 * 1024 });

console.log("\nAjoute cette ligne dans backend/.env :\n");
const stored = `scrypt:${N}:${r}:${p}:${salt.toString("base64url")}:${hash.toString("base64url")}`;
console.log(`ADMIN_PASSWORD_HASH=${stored}\n`);
console.log("Pour un compte supplémentaire, ajoute plutôt dans EXTRA_ADMINS (une entrée par compte) :\n");
console.log(`EXTRA_ADMINS='[{"username":"NOM","hash":"${stored}"}]'\n`);