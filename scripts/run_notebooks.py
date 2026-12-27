"""Execute all five notebooks and save the results."""
import argparse
import base64
from contextlib import redirect_stdout
import io
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def execute_cells(path):
    """Run notebook cells as Python when a local Jupyter kernel dependency is unavailable."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    notebook = json.loads(path.read_text(encoding="utf8"))
    original = Path.cwd()
    try:
        os.chdir(path.parent)
        scope = {"display": print, "__name__": "__main__"}
        count = 0
        for cell in notebook["cells"]:
            if cell["cell_type"] != "code":
                continue
            count += 1
            stdout = io.StringIO()
            with redirect_stdout(stdout):
                exec(compile("".join(cell["source"]), f"{path.name} cell {count}", "exec"), scope)
            outputs = []
            if stdout.getvalue():
                outputs.append({"output_type": "stream", "name": "stdout", "text": stdout.getvalue().splitlines(True)})
            for fig in plt.get_fignums():
                png = io.BytesIO()
                plt.figure(fig).savefig(png, format="png", dpi=105, bbox_inches="tight")
                outputs.append({"output_type": "display_data", "metadata": {},
                                "data": {"image/png": base64.b64encode(png.getvalue()).decode("ascii")}})
            plt.close("all")
            cell["execution_count"] = count
            cell["outputs"] = outputs
        path.write_text(json.dumps(notebook, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
    finally:
        os.chdir(original)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--python-cells", action="store_true", help="Run cells in Python without launching a Jupyter kernel")
    args = parser.parse_args()
    for path in sorted((ROOT / "notebooks").glob("*.ipynb")):
        if args.python_cells:
            execute_cells(path)
        else:
            import nbformat
            from nbclient import NotebookClient
            notebook = nbformat.read(path, as_version=4)
            NotebookClient(notebook, timeout=120, kernel_name="decisioniq",
                           resources={"metadata": {"path": str(path.parent)}}).execute()
            nbformat.write(notebook, path)
        print(f"Executed {path.name}")
