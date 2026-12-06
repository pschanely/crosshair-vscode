import * as vscode from 'vscode'
import * as pathModule from 'path'
import {
  getPythonExecutable,
  initializePython,
  onDidChangePythonInterpreter,
} from './common/python'
import {
  LanguageClient,
  LanguageClientOptions,
  RevealOutputChannelOn,
  ServerOptions,
} from 'vscode-languageclient/node'
import { Uri } from 'vscode'
import {
  AnalysisStatus,
  STATUS_NOTIFICATION,
  statusText,
  statusTooltip,
} from './status'

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const INSTALL_HINT = "Install it with 'pip install crosshair-tool'"

function getCommandLineArguments(): string[] {
  const config = vscode.workspace.getConfiguration('crosshair-vscode')
  const contractKind = config.get('contract_kind')
  const args = []
  if (contractKind !== 'default (PEP316, deal, or icontract)') {
    args.push(`--analysis_kind=${contractKind}`)
  }
  const maxIterations = config.get<number>('max_uninteresting_iterations', 125)
  // The default is left implicit so that older CrossHair versions can still start.
  if (maxIterations !== 125) {
    args.push(`--max_uninteresting_iterations=${maxIterations}`)
  }
  return args
}

async function inferPythonPath(resource?: Uri): Promise<string> {
  return (await getPythonExecutable(resource)) ?? 'python'
}

/**
 * Run CrossHair in a terminal, replacing any earlier terminal with the same name.
 *
 * @param name of the terminal
 * @param pythonPath of the interpreter that runs CrossHair
 * @param file whose workspace folder (or directory) becomes the working directory
 * @param args to pass to the crosshair command
 */
function runInRestartedTerminal(
  name: string,
  pythonPath: string,
  file: Uri,
  args: string[]
): void {
  for (const terminal of vscode.window.terminals) {
    if (terminal.name === name) {
      terminal.dispose()
    }
  }
  const cwd =
    vscode.workspace.getWorkspaceFolder(file)?.uri.fsPath ??
    pathModule.dirname(file.fsPath)
  const terminal = vscode.window.createTerminal({
    name,
    cwd,
    shellPath: pythonPath,
    shellArgs: ['-m', 'crosshair', ...args],
  })
  terminal.show()
}

/**
 * Find the file a command applies to: the one clicked in the explorer, or else
 * the one in the active editor.
 */
function inferFile(event: any): Uri | undefined {
  if (event instanceof Uri) {
    return event
  }
  return vscode.window.activeTextEditor?.document.uri
}

function inferLine(): number | null {
  if (vscode.window.activeTextEditor === undefined) {
    return null
  }

  const line: number = vscode.window.activeTextEditor.selection.active.line + 1
  return line
}

async function saveActiveDocument(): Promise<void> {
  const document = vscode.window.activeTextEditor?.document
  if (document?.isDirty) {
    await document.save()
  }
}

async function executeWatchCommand(event: any) {
  const file = inferFile(event)
  if (file === undefined) {
    return
  }
  await saveActiveDocument()
  runInRestartedTerminal('crosshair watch', await inferPythonPath(file), file, [
    'watch',
    ...getCommandLineArguments(),
    file.fsPath,
  ])
}

async function executeCoverCommand(event: any) {
  const file = inferFile(event)
  const line = inferLine()
  if (file === undefined || line === null) {
    vscode.window.showErrorMessage(
      'Open a Python file and place the cursor in a function to generate tests.'
    )
    return
  }
  await saveActiveDocument()
  runInRestartedTerminal('crosshair cover', await inferPythonPath(file), file, [
    'cover',
    '--example_output_format=pytest',
    '--per_condition_timeout=5',
    `${file.fsPath}:${line}`,
  ])
}

function executePickCommand(event: any) {
  const file = inferFile(event)
  const line: number | null = inferLine()
  const fileName = file ? pathModule.basename(file.fsPath) : ''

  const quickPick = vscode.window.createQuickPick()
  quickPick.canSelectMany = false
  const items: vscode.QuickPickItem[] = []

  if (localState && localState.lsClient === undefined) {
    items.push({
      label: 'start',
      description: `Start CrossHair background watcher`,
    })
  } else {
    items.push({
      label: 'stop',
      description: `Stop CrossHair background watcher`,
    })
  }
  if (fileName.endsWith('.py')) {
    items.push({
      label: 'watch in terminal',
      description: `Watch ${fileName} with CrossHair in the terminal`,
    })
    if (line !== null) {
      // items.push({
      //   label: 'diff behavior',
      //   description: `Find behavior changes in the function at line ${line}`,
      // })
      items.push({
        label: 'generate tests',
        description: `Generate tests to cover the function at line ${line}`,
      })
    }
  }
  if (localState?.outputChannel) {
    items.push({
      label: 'show logs',
      description:
        'Show the CrossHair background checker logs in the output panel',
    })
  }
  items.push({
    label: 'help',
    description: `Open CrossHair's documentation in your browser`,
  })
  quickPick.items = items

  quickPick.onDidAccept(async (e) => {
    quickPick.hide()
    switch (quickPick.selectedItems.length) {
      case 0:
        break
      case 1:
        {
          const label = quickPick.selectedItems[0].label

          switch (label) {
            case 'start':
              if (localState && localState.lsClient === undefined) {
                await requestServerStart()
              }
              break
            case 'stop':
              if (localState && localState.lsClient !== undefined) {
                await requestServerStop()
              }
              break
            // case 'diff behavior':
            //   executeCommandAt(event, 'diffbehavior', await inferPythonPath())
            //   break
            case 'generate tests':
              await executeCoverCommand(event)
              break
            case 'watch in terminal':
              await executeWatchCommand(event)
              break
            case 'show logs':
              localState!.outputChannel.show(true)
              break
            case 'help':
              vscode.env.openExternal(
                Uri.parse('https://crosshair.readthedocs.io/en/latest/')
              )
              break
            default:
              vscode.window.showErrorMessage(
                `Bug: unhandled action for crosshair quick pick: ${label}`
              )
              break
          }
        }
        break
      default:
        vscode.window.showErrorMessage(
          'Bug: unexpectedly select multiple actions for crosshair quick pick.'
        )
        break
    }
  })
  quickPick.show()
}

export async function createServer(
  pythonPath: string,
  outputChannel: vscode.OutputChannel
): Promise<LanguageClient | undefined> {
  const serverName = 'CrossHair'

  // Abort if CrossHair (with its language server) is not installed:
  try {
    await promisify(execFile)(pythonPath, ['-c', 'import crosshair.lsp_server'])
  } catch (e) {
    return undefined
  }

  const args = ['-m', 'crosshair', 'server'].concat(getCommandLineArguments())
  outputChannel.appendLine(`Running: ${[pythonPath, ...args].join(' ')}`)
  const serverOptions: ServerOptions = {
    command: pythonPath,
    args,
    options: { cwd: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath },
  }

  const clientOptions: LanguageClientOptions = {
    // Register the server for python documents
    documentSelector: [{ scheme: 'file', language: 'python' }],
    outputChannel,
    traceOutputChannel: outputChannel,
    revealOutputChannelOn: RevealOutputChannelOn.Never,
  }

  return new LanguageClient(
    serverName,
    serverName,
    serverOptions,
    clientOptions
  )
}

export async function requestServerStop() {
  if (localState) {
    localState.wantsToRun = false
    if (localState.lsClient) {
      await stopServer()
    }
  }
}

export async function requestServerStart() {
  if (localState) {
    localState.wantsToRun = true
    await restartServer(true)
  }
}

async function stopServer() {
  await localState!.setServerStatus('stopping')
  await localState!.lsClient!.stop()
  localState!.lsClient = undefined
  await localState!.setServerStatus('off')
}

export async function restartServer(showDependencyWarning: boolean = false) {
  const oldLSClient = localState!.lsClient
  if (oldLSClient !== undefined) {
    await stopServer()
  }
  const channel = localState!.outputChannel
  const pythonPath = await getPythonExecutable()
  if (pythonPath === undefined) {
    return
  }
  const newLSClient = await createServer(pythonPath, channel)
  if (newLSClient === undefined) {
    channel.appendLine(`CrossHair is not installed for ${pythonPath}.`)
    channel.appendLine(INSTALL_HINT)
    if (showDependencyWarning) {
      vscode.window.showErrorMessage(
        `CrossHair is not installed in the selected Python environment. ${INSTALL_HINT}`
      )
    }
    return
  }
  channel.appendLine(`Server start requested.`)
  await localState!.setServerStatus('starting')
  try {
    await newLSClient.start()
  } catch (e) {
    await localState!.setServerStatus('off')
    return
  }

  if (localState!.lsClient === undefined) {
    localState!.lsClient = newLSClient
    newLSClient.onNotification(
      STATUS_NOTIFICATION,
      (status: AnalysisStatus) => {
        if (localState?.lsClient === newLSClient) {
          localState.analysisStatus = status
          updateStatusBarItem()
        }
      }
    )
    await localState!.setServerStatus('on')
  } else {
    // A concurrent start beat us; shut ourself down:
    channel.appendLine(
      'client changed underneath during restart; aborting start'
    )
    await newLSClient.stop()
  }
}

class LocalState {
  statusBarItem: vscode.StatusBarItem
  outputChannel: vscode.OutputChannel
  lsClient?: LanguageClient
  serverStatus: string
  analysisStatus?: AnalysisStatus
  wantsToRun: boolean

  constructor(
    statusBarItem: vscode.StatusBarItem,
    outputChannel: vscode.OutputChannel
  ) {
    this.outputChannel = outputChannel
    this.statusBarItem = statusBarItem
    this.serverStatus = 'off'
    this.wantsToRun = vscode.workspace
      .getConfiguration('crosshair-vscode')
      .get('autostart') as boolean
  }

  async setServerStatus(status: string) {
    this.serverStatus = status
    this.analysisStatus = undefined
    await vscode.commands.executeCommand(
      'setContext',
      'crosshair-vscode.server-status',
      status
    )
    updateStatusBarItem()
  }
}

let localState: LocalState | undefined

export async function activate(context: vscode.ExtensionContext) {
  const channel = vscode.window.createOutputChannel('CrossHair')

  context.subscriptions.push(
    vscode.commands.registerCommand('crosshair-vscode.start', async (event) => {
      if (localState && localState.lsClient === undefined) {
        localState.wantsToRun = true
        await requestServerStart()
      }
    })
  )

  context.subscriptions.push(
    vscode.commands.registerCommand('crosshair-vscode.stop', async (event) => {
      if (localState && localState.lsClient !== undefined) {
        localState.wantsToRun = false
        await requestServerStop()
      }
    })
  )

  const statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    105
  )
  statusBarItem.command = 'crosshair-vscode.pick'
  context.subscriptions.push(statusBarItem)

  localState = new LocalState(statusBarItem, channel)
  updateStatusBarItem()

  context.subscriptions.push(
    vscode.commands.registerCommand('crosshair-vscode.pick', async (event) =>
      executePickCommand(event)
    )
  )

  context.subscriptions.push(
    vscode.commands.registerCommand('crosshair-vscode.watch', async (event) =>
      executeWatchCommand(event)
    )
  )

  context.subscriptions.push(
    vscode.commands.registerCommand(
      'crosshair-vscode.gentests',
      async (event) => executeCoverCommand(event)
    )
  )

  context.subscriptions.push(
    onDidChangePythonInterpreter(async () => {
      if (localState && localState.wantsToRun) {
        channel.appendLine('interpreter change detected - restarting')
        // There is often an interpreter change near activation; wait a bit to ensure
        // a server with the final interpreter wins:
        await new Promise((resolve) => setTimeout(resolve, 500))
        await restartServer()
      }
    })
  )

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration(
      async (e: vscode.ConfigurationChangeEvent) => {
        if (
          (e.affectsConfiguration('crosshair-vscode.contract_kind') ||
            e.affectsConfiguration(
              'crosshair-vscode.max_uninteresting_iterations'
            )) &&
          localState &&
          localState.wantsToRun
        ) {
          await restartServer()
        }
      }
    )
  )

  return initializePython(context.subscriptions).then(() => {
    if (localState?.wantsToRun) {
      return restartServer()
    }
  })
}

function updateStatusBarItem() {
  if (localState?.statusBarItem !== undefined) {
    const statusBarItem = localState.statusBarItem
    const analysisStatus = localState.analysisStatus
    if (analysisStatus === undefined) {
      statusBarItem.text = `CH ${localState.serverStatus}`
      statusBarItem.tooltip = undefined
    } else {
      statusBarItem.text = statusText(analysisStatus)
      statusBarItem.tooltip = statusTooltip(analysisStatus)
    }
    statusBarItem.show()
  }
}

export async function deactivate() {
  if (localState && localState.lsClient) {
    await localState!.lsClient!.stop()
  }
}
