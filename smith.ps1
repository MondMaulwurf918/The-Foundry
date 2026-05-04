$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$cliPath = Join-Path $repoRoot "packages\coding-agent\src\cli.ts"
npx tsx $cliPath @args
