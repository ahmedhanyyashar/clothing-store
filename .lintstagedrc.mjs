// One entry covers every staged file, so the steps run in order and never
// write the same file at the same time.
//
// Windows limits a command line to about 8000 characters, and the staged
// paths are absolute. Each step therefore gets the files in chunks that stay
// under the limit, instead of one command with every path.
const MAX_LENGTH = 6000

const CODE = /\.(js|jsx|ts|tsx)$/

function chunk(files) {
  const groups = []
  let current = []
  let length = 0
  for (const file of files) {
    const quoted = `"${file}"`
    if (
      current.length > 0 &&
      length + quoted.length + 1 > MAX_LENGTH
    ) {
      groups.push(current)
      current = []
      length = 0
    }
    current.push(quoted)
    length += quoted.length + 1
  }
  if (current.length > 0) groups.push(current)
  return groups.map((group) => group.join(" "))
}

function each(command, files) {
  return chunk(files).map((group) => `${command} ${group}`)
}

const config = {
  "*.{js,jsx,ts,tsx,json,md,yml,yaml}": (files) => {
    const code = files.filter((file) => CODE.test(file))
    return [
      ...each("eslint --fix", code),
      ...each("prettier --write", files),
    ]
  },
}

export default config
