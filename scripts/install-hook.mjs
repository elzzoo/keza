import { copyFileSync, chmodSync, existsSync, mkdirSync, statSync } from "fs";

// Skip outside a git repo (Vercel builds) and in linked worktrees, where .git is a file
if (!existsSync(".git") || !statSync(".git").isDirectory()) process.exit(0);

mkdirSync(".git/hooks", { recursive: true });
copyFileSync("scripts/pre-push", ".git/hooks/pre-push");
chmodSync(".git/hooks/pre-push", 0o755);
console.log("✅ pre-push hook installé");
