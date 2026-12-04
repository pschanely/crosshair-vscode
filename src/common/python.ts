import { Disposable, Event, EventEmitter, Uri } from 'vscode'
import { PythonExtension } from '@vscode/python-extension'

const onDidChangePythonInterpreterEvent = new EventEmitter<void>()
export const onDidChangePythonInterpreter: Event<void> =
  onDidChangePythonInterpreterEvent.event

export async function initializePython(
  disposables: Disposable[]
): Promise<void> {
  const api = await PythonExtension.api()
  disposables.push(
    api.environments.onDidChangeActiveEnvironmentPath(() =>
      onDidChangePythonInterpreterEvent.fire()
    )
  )
}

/**
 * Get the path of the Python executable selected for the given resource.
 *
 * @param resource file or workspace folder; the whole workspace if omitted
 * @returns the executable path, or undefined if none is selected
 */
export async function getPythonExecutable(
  resource?: Uri
): Promise<string | undefined> {
  const environments = (await PythonExtension.api()).environments
  const environment = await environments.resolveEnvironment(
    environments.getActiveEnvironmentPath(resource)
  )
  return environment?.executable.uri?.fsPath
}
