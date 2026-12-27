param(
    [Parameter(Mandatory=$true)]
    [ValidateSet("setup","api","web","test")]
    [string]$Task
)
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot
$env:TEMP = Join-Path $root ".cache\tmp"
$env:TMP = $env:TEMP
$env:UV_CACHE_DIR = Join-Path $root ".cache\uv"
$env:XDG_CACHE_HOME = Join-Path $root ".cache"
$env:HF_HOME = Join-Path $root ".cache\models"
$env:NEXT_TELEMETRY_DISABLED = "1"
$env:PYTHONPATH = Join-Path $root ".runtime\python"
$env:PYTHONUTF8 = "1"
$env:OPENBLAS_NUM_THREADS = "1"
$env:OMP_NUM_THREADS = "1"
[IO.Directory]::CreateDirectory($env:TEMP) | Out-Null
Push-Location $root
try {
    switch ($Task) {
        "setup" {
            $runner = (Get-Command python.exe).Source
            uv pip install --python $runner --target $env:PYTHONPATH -r backend/requirements-dev.txt
            if ($LASTEXITCODE -ne 0) { throw "Python dependency installation failed." }
            pnpm --dir frontend install --frozen-lockfile --store-dir (Join-Path $root ".cache\pnpm")
        }
        "api" {
            Set-Location backend
            python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
        }
        "web" {
            if (-not $env:NEXT_PUBLIC_API_URL) { $env:NEXT_PUBLIC_API_URL = "http://127.0.0.1:8000" }
            pnpm --dir frontend dev --hostname 127.0.0.1
        }
        "test" {
            Push-Location backend
            try { python -m pytest -q; if ($LASTEXITCODE -ne 0) { throw "Backend tests failed." } }
            finally { Pop-Location }
            pnpm --dir frontend lint
            if ($LASTEXITCODE -ne 0) { throw "Frontend lint failed." }
            pnpm --dir frontend typecheck
            if ($LASTEXITCODE -ne 0) { throw "Frontend typecheck failed." }
            if (-not $env:NEXT_PUBLIC_API_URL) { $env:NEXT_PUBLIC_API_URL = "http://127.0.0.1:8000" }
            pnpm --dir frontend build
        }
    }
    if ($LASTEXITCODE -ne 0) { throw "DecisionIQ command failed with exit code $LASTEXITCODE." }
}
finally { Pop-Location }
