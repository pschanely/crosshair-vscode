# crosshair-vscode

Crosshair-vscode is an extension for [Visual Studio Code (VS Code)][vscode] that
allows you to statically test your Python code using [CrossHair][crosshair-tool].

## Installation

Crosshair-vscode has two dependencies:
* The Python extension [ms-python.python][ms-python.python] for
  [VS Code][vscode], and
* The Python package [crosshair-tool][crosshair-tool].

**ms-python.python**.
Use the Visual Studio marketplace to install the extension ms-python.python by
following [this link][ms-python.python].

**crosshair-tool**. The easiest way to install the
[crosshair-tool][crosshair-tool] package is to open the terminal tab and run pip3:

```
pip3 install crosshair-tool
```

This package must be installed in each Python environment that you wish to use. (the environment is displayed and can be changed in the status bar)

**crosshair-vscode**.
Use the Visual Studio marketplace to install the extension by
following [this link][crosshair-vscode].

[vscode]: https://code.visualstudio.com/
[ms-python.python]: https://marketplace.visualstudio.com/items?itemName=ms-python.python
[crosshair-tool]: https://pypi.org/project/crosshair-tool/
[venv]: https://docs.python.org/3/tutorial/venv.html
[vscode-venv]: https://code.visualstudio.com/docs/python/environments
[crosshair-vscode]: https://marketplace.visualstudio.com/items?itemName=CrossHair.crosshair

## Usage

The extension can be accessed from the status bar. When editing Python files, you'll see a new item labeled "CH off" (or "CH on" if the background watcher is already running).

<img src="https://raw.githubusercontent.com/pschanely/crosshair-vscode/main/readme/status-bar-item.png" width=100 alt="status bar item" />

Click on this item to open a menu and perform various commands.

<img src="https://raw.githubusercontent.com/pschanely/crosshair-vscode/main/readme/quick-pick.png" width=450 alt="crosshair menu" />

Most importantly, you'll want to start the background watcher; by default, it does not auto-start. Once started, CrossHair will attempt to detect contract counterexamples in the background. When it finds something, you'll see it highlighted like this:

<img src="https://raw.githubusercontent.com/pschanely/crosshair-vscode/main/readme/example-error.png" width=550 alt="example crosshair error" />


While the background watcher runs, the status bar item shows "CH analyzing" or "CH idle". CrossHair goes idle once it has stopped making progress on every open file, and resumes when a file (or something it imports) changes. Hover over the item to see each file's progress.

NOTE: To reduce wasteful computation, the background watcher only checks contracts in files that are open. You may decide to leave some files open to ensure some contracts continue to be checked as you work.

If you want to be even more targeted by just checking an individual file, use the "watch in terminal" command.


## Commands

The extension defines the following commands:

* `crosshair-vscode.pick`. Show a quick pick that allows you to select a command
  to execute.
  
  This is handy if you do not want to memorize individual commands, and want to set up
  a single keyboard shortcut to invoke crosshair-vscode.

* `crosshair-vscode.start`. Start the background watcher process.

* `crosshair-vscode.stop`. Stop the background watcher process.

* `crosshair-vscode.watch`. Open a new terminal watching a file with crosshair.

   There is an optional argument indicating the path to a file.
   If no path is given, watch the current active file in the editor.

* `crosshair-vscode.gentests`. Produce tests for the function at the current cursor position.


## Settings

Search your VSCode settings for "crosshair" to see the options that you can configure. Here, you can do things like set project-specific contract types (icontract vs asserts), limit how much effort CrossHair spends on each file, and change whether the background watcher automatically starts.

## Contributing

Please see [CONTRIBUTING.md] for how to help us with development of the extension.

## Credits

This plugin was authored by
[Marko Ristin](https://github.com/mristin)
and is now maintained by [Phillip Schanely](https://github.com/pschanely).

## Versioning

We follow a bit unusual semantic versioning schema:

* X is the oldest supported major version of
  [crosshair-tool],
* Y is the minor version (odd numbers are pre-release versions), and
* Z is the patch version (only bug fixes).

## Release Notes

### 0.0.1

Initial release of crosshair-vscode.

### 0.0.2

CrossHair now runs transparently in the background and highlights counterexamples directly in your code, just like a typechecker or linter would.
You can stop or start CrossHair in the status bar.
Some of the more specialized check commands have been removed, as background execution is the recommended way to use CrossHair.

### 0.2.0

A non-pre-release release of 0.0.2; there are no changes.
(We're moving to the VSCode recommendation of using even minor version numbers for release versions)

### 0.2.1

Removes the possibility for leaked CrossHair workers when closing the editor window without explicitly stopping the background runner.

### 0.4.0

* The status bar shows whether the background watcher is analyzing or idle, and its tooltip shows each open file's progress. (requires CrossHair 0.0.117 or later)
* Add the `crosshair-vscode.max_uninteresting_iterations` setting, to set the most effort CrossHair spends checking each condition. (values other than the default, 125, require CrossHair 0.0.117 or later)
* Requires VS Code 1.82 or newer.
* Only `crosshair-tool` needs to be installed; it brings the language server's dependencies with it.
* Fixed starting the background watcher when no folder is open.
* Fixed the terminal commands for interpreter and file paths containing spaces or quotes, and removed the delay before they start.
* The terminal commands use the Python environment selected for the file's workspace folder.
* The background watcher no longer receives unsaved and notebook documents, which it cannot analyze.
* Includes the 0.2.1 fix above, which was not published to the Marketplace.
