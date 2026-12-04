import * as vscode from 'vscode'

export const STATUS_NOTIFICATION = 'crosshair/status'

/** Progress on one file, as reported by the server's `crosshair/status`. */
export interface FileStatus {
  uri: string
  running: boolean
  settleReason: 'no_open_conditions' | 'budget_cap' | 'quiet' | null
  budget: number
  analyses: number
  paths: number
  openConditions: number | null
  concludedConditions: number
  messageCounts: Record<string, number>
}

/** The params of the server's `crosshair/status` notification. */
export interface AnalysisStatus {
  state: 'analyzing' | 'idle'
  paths: number
  files: FileStatus[]
}

const SETTLE_REASON_LABELS = {
  no_open_conditions: 'done: every condition confirmed or refuted',
  budget_cap: 'done: reached the effort limit',
  quiet: 'done: stopped finding anything new',
}

function fileState(file: FileStatus): string {
  if (file.settleReason !== null) {
    return (
      SETTLE_REASON_LABELS[file.settleReason] ?? `done: ${file.settleReason}`
    )
  }
  return file.running ? 'analyzing' : 'waiting'
}

function escapeTableCell(text: string): string {
  return text.replace(/[\\`*_{}[\]()#+\-.!|<>]/g, '\\$&')
}

export function statusText(status: AnalysisStatus): string {
  return status.state === 'idle'
    ? '$(check) CH idle'
    : '$(sync~spin) CH analyzing'
}

export function statusTooltip(status: AnalysisStatus): vscode.MarkdownString {
  const settled = status.files.filter((f) => f.settleReason !== null).length
  const lines = [
    `**CrossHair** is ${status.state}: ${settled} of ${status.files.length} ` +
      `files done, ${status.paths.toLocaleString()} paths explored.`,
  ]
  if (status.files.length > 0) {
    lines.push(
      '',
      '| File | State | Open | Concluded | Paths |',
      '| --- | --- | ---: | ---: | ---: |'
    )
    for (const file of status.files) {
      const name = vscode.workspace.asRelativePath(vscode.Uri.parse(file.uri))
      const cells = [
        escapeTableCell(name),
        fileState(file),
        file.openConditions === null ? '?' : `${file.openConditions}`,
        `${file.concludedConditions}`,
        file.paths.toLocaleString(),
      ]
      lines.push(`| ${cells.join(' | ')} |`)
    }
  }
  return new vscode.MarkdownString(lines.join('\n'))
}
