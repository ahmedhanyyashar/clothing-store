// Runs one command on the shop's server through AWS Systems Manager and prints
// its output. Exits 1 when the command fails. The deploy workflow and a person
// at a shell use it the same way, so no port is open for either.
// Usage: node scripts/remote.mjs "<command>"      (INSTANCE_ID in the environment)
import { execFileSync } from "node:child_process"

const command = process.argv[2]
const instance = process.env.INSTANCE_ID
if (!command || !instance) {
  console.error(
    'Usage: INSTANCE_ID=i-... node scripts/remote.mjs "<command>"'
  )
  process.exit(2)
}

const aws = (...args) =>
  execFileSync("aws", args, { encoding: "utf8" }).trim()

const id = aws(
  "ssm",
  "send-command",
  "--instance-ids",
  instance,
  "--document-name",
  "AWS-RunShellScript",
  "--parameters",
  JSON.stringify({ commands: [command] }),
  "--query",
  "Command.CommandId",
  "--output",
  "text"
)
if (!id || id === "None") {
  console.error("The command did not start.")
  process.exit(1)
}

let ok = true
try {
  // waits about three minutes; a longer command needs a second look with
  // `aws ssm get-command-invocation`
  aws(
    "ssm",
    "wait",
    "command-executed",
    "--command-id",
    id,
    "--instance-id",
    instance
  )
} catch {
  ok = false
}

console.log(
  aws(
    "ssm",
    "get-command-invocation",
    "--command-id",
    id,
    "--instance-id",
    instance,
    "--query",
    "[Status,StandardOutputContent,StandardErrorContent]",
    "--output",
    "text"
  )
)
if (!ok) {
  console.error(
    `The command failed on the server: ${command}`
  )
  process.exit(1)
}
