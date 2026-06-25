"use client";

import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Eye,
  FileText,
  Ghost,
  Info,
  KeyRound,
  Radio,
  Sparkles,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useDeferredValue, useState } from "react";
import {
  decodeMixedGhostText,
  encodeG3,
  hashPassphrase,
  humaniseGhostError,
  isProbablyRawGhost,
  type CipherIssue,
  type CipherWarning,
  type RevealBlock,
} from "@/lib/cipher";

type OperationKind = "idle" | "encode" | "decode";
type StatusTone = "idle" | "success" | "notice" | "error";

interface OperationState {
  kind: OperationKind;
  tone: StatusTone;
  message: string;
  blocks: RevealBlock[];
  errors: CipherIssue[];
  warnings: CipherWarning[];
}

const EMPTY_OPERATION: OperationState = {
  kind: "idle",
  tone: "idle",
  message: "Receiver idle. Type a message or paste a signal.",
  blocks: [],
  errors: [],
  warnings: [],
};

interface InfoTipProps {
  label: string;
  children: React.ReactNode;
  align?: "left" | "right";
}

function InfoTip({ label, children, align = "right" }: InfoTipProps) {
  return (
    <span className={`info-tip info-${align}`}>
      <button type="button" className="info-trigger" aria-label={`Explain ${label}`}>
        <Info aria-hidden="true" />
      </button>
      <span role="tooltip" className="info-bubble">
        <span className="info-frequency">FIELD NOTE // {label}</span>
        {children}
      </span>
    </span>
  );
}

interface ToggleProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description: string;
  tooltip: string;
}

function Toggle({ id, checked, onChange, label, description, tooltip }: ToggleProps) {
  return (
    <div className="toggle-row">
      <label htmlFor={id} className="toggle-label">
        <span className="toggle-copy">
          <span className="toggle-title">{label}</span>
          <span className="toggle-description">{description}</span>
        </span>
        <input
          id={id}
          className="toggle-input"
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="toggle-track" aria-hidden="true">
          <span className="toggle-knob" />
        </span>
      </label>
      <InfoTip label={label}>{tooltip}</InfoTip>
    </div>
  );
}

interface ActionButtonProps {
  icon: LucideIcon;
  children: React.ReactNode;
  onClick: () => void;
  primary?: boolean;
}

function ActionButton({ icon: Icon, children, onClick, primary = false }: ActionButtonProps) {
  return (
    <button type="button" onClick={onClick} className={primary ? "signal-button" : "secondary-button"}>
      <span>{children}</span>
      <Icon aria-hidden="true" />
    </button>
  );
}

interface EditorProps {
  label: string;
  icon: LucideIcon;
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  placeholder: string;
  signalPresent?: boolean;
}

function Editor({ label, icon: Icon, value, onChange, readOnly, placeholder, signalPresent = false }: EditorProps) {
  const id = readOnly ? "ghost-output" : "cipher-input";
  return (
    <section className="editor-panel">
      <div className="editor-header">
        <div className="editor-label">
          <Icon aria-hidden="true" />
          <label htmlFor={id}>{label}</label>
        </div>
        <span>{Array.from(value).length.toLocaleString()} units</span>
      </div>
      <div className="editor-body">
        <textarea
          id={id}
          value={value}
          onChange={onChange ? (event) => onChange(event.target.value) : undefined}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-label={label}
          placeholder={placeholder}
          className={`cipher-textarea ${signalPresent ? "signal-textarea" : ""}`}
        />
        <span className="editor-index" aria-hidden="true">01</span>
        {signalPresent ? (
          <span className="payload-presence" aria-hidden="true">
            <span /> ghost payload present
          </span>
        ) : null}
      </div>
    </section>
  );
}

function IssuePanel({ errors, warnings }: { errors: CipherIssue[]; warnings: CipherWarning[] }) {
  if (errors.length === 0 && warnings.length === 0) return null;
  const visibleErrors = errors.slice(0, 3);

  if (visibleErrors.length > 0) {
    return (
      <div className="issue-panel issue-error" aria-live="polite">
        <X aria-hidden="true" />
        <div>
          <strong>Signal could not be read</strong>
          <ul>
            {visibleErrors.map((error, index) => <li key={`${error.code}-${index}`}>{humaniseGhostError(error)}</li>)}
          </ul>
          {errors.length > 3 ? <p>There are more issues, but fixing the first few may solve it.</p> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="issue-panel issue-notice" aria-live="polite">
      <AlertTriangle aria-hidden="true" />
      <div>
        <strong>Signal note</strong>
        <ul>
          {warnings.slice(0, 3).map((warning, index) => <li key={`${warning.code}-${index}`}>{warning.message}</li>)}
        </ul>
      </div>
    </div>
  );
}

function Telemetry({ blocks }: { blocks: RevealBlock[] }) {
  const deferredBlocks = useDeferredValue(blocks);
  const visibleBlocks = deferredBlocks.slice(0, 42);
  return (
    <section className="telemetry" aria-label="Reveal telemetry">
      <div className="telemetry-head">
        <span><Eye aria-hidden="true" /> Hidden signal, made visible</span>
        <span>TRIT STREAM // {blocks.length.toString().padStart(2, "0")}</span>
      </div>
      {visibleBlocks.length > 0 ? (
        <div className="telemetry-stream">
          {visibleBlocks.map((block, index) => (
            <span className="telemetry-block" key={`${index}-${block.value}`}>
              <b>{block.label}</b>
              <ArrowRight aria-hidden="true" />
              <em>{block.trits.join("")}</em>
              <small>[{block.trits.join(",")}]</small>
            </span>
          ))}
          {blocks.length > visibleBlocks.length ? <span className="telemetry-more">+{blocks.length - visibleBlocks.length} more</span> : null}
        </div>
      ) : (
        <p className="telemetry-empty">Encode or decode a signal to see its hidden ternary rhythm.</p>
      )}
    </section>
  );
}

export function GhostTernaryApp() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [numericShift, setNumericShift] = useState(0);
  const [passphrase, setPassphrase] = useState("");
  const [reveal, setReveal] = useState(false);
  const [operation, setOperation] = useState<OperationState>(EMPTY_OPERATION);
  const [copied, setCopied] = useState(false);

  const effectiveShift = passphrase ? hashPassphrase(passphrase) : numericShift;
  const outputIsFramed = operation.kind === "encode" && output.length > 0;

  function editInput(value: string) {
    setInput(value);
    setOperation(EMPTY_OPERATION);
  }

  function runEncode() {
    const result = encodeG3(input, effectiveShift);
    const removedCharacters = result.warnings.some((warning) => warning.code === "REMOVED_CHARACTERS");
    const normalizedInput = result.warnings.some((warning) => warning.code === "NORMALIZED_INPUT");

    setInput(result.normalizedInput);
    setOutput(result.framedGhost);
    setOperation({
      kind: "encode",
      tone: "success",
      message: removedCharacters
        ? "Cleaned unsupported characters before encoding."
        : normalizedInput
          ? "Cleaned the message and converted it to Ghost Ternary."
          : "Converted text to Ghost Ternary.",
      blocks: result.blocks,
      errors: [],
      warnings: result.warnings,
    });
  }

  function runDecode() {
    const result = decodeMixedGhostText(input, effectiveShift);
    if (!result.ok) {
      setOutput("");
      setOperation({
        kind: "decode",
        tone: "error",
        message: "The receiver found a damaged signal.",
        blocks: result.blocks,
        errors: result.errors,
        warnings: result.warnings,
      });
      return;
    }

    setOutput(result.text);
    const noSignal = result.warnings.some((warning) => warning.code === "NO_GHOST_SIGNAL");
    setOperation({
      kind: "decode",
      tone: noSignal ? "notice" : "success",
      message: noSignal
        ? "No ghost signal found. Text left unchanged."
        : result.signalsDecoded > 1
          ? `${result.signalsDecoded} ghost signals translated.`
          : "Ghost signal translated.",
      blocks: result.blocks,
      errors: [],
      warnings: result.warnings.filter((warning) => warning.code !== "NO_GHOST_SIGNAL"),
    });

  }

  async function copyOutput() {
    if (output.length === 0) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  function swap() {
    setInput(output);
    setOutput(input);
    setOperation(EMPTY_OPERATION);
  }

  function clear() {
    setInput("");
    setOutput("");
    setOperation(EMPTY_OPERATION);
    setCopied(false);
  }

  return (
    <main className="terminal-shell">
      <div className="ambient-grid" aria-hidden="true" />
      <div className="scan-line" aria-hidden="true" />
      <div className="terminal-page">
        <header className="terminal-header">
          <div className="brand-lockup">
            <div className="ghost-mark" aria-hidden="true"><span /><span /><span /></div>
            <div>
              <h1>Ghost Ternary</h1>
              <p>Hide a message in spaces and line breaks.</p>
            </div>
          </div>
          <div className="signal-listening"><span /> signal listening</div>
        </header>

        <section className="terminal-workspace" aria-label="Ghost Ternary translator">
          <Editor
            label="Message / signal input"
            icon={FileText}
            value={input}
            onChange={editInput}
            placeholder="Type a message, or paste a ghost signal hidden in text…"
            signalPresent={isProbablyRawGhost(input) || input.includes("˛")}
          />

          <nav className="action-rail" aria-label="Translation actions">
            <ActionButton icon={ArrowRight} onClick={runEncode} primary>Encode</ActionButton>
            <ActionButton icon={ArrowLeft} onClick={runDecode}>Decode</ActionButton>
            <span className="action-divider" />
            <ActionButton icon={ArrowDownUp} onClick={swap}>Swap</ActionButton>
            <ActionButton icon={Trash2} onClick={clear}>Clear</ActionButton>
          </nav>

          <div className="transmission-column">
            <Editor
              label="Transmission"
              icon={Ghost}
              value={output}
              readOnly
              placeholder="Your framed ghost signal will appear here…"
              signalPresent={outputIsFramed}
            />
            <div className="copy-row">
              <button
                type="button"
                className="copy-primary"
                onClick={copyOutput}
                disabled={output.length === 0}
              >
                {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {copied ? "Copied exactly" : "Copy output"}
              </button>
            </div>
            <div className="frame-note">
              <InfoTip label="Ghost frame" align="left">
                The symbols mark where the invisible message begins and ends, so chat apps do not treat it as nothing.
              </InfoTip>
              <p>The <b>˛</b> and <b>¸</b> frame tells chat apps where the invisible message begins and ends.</p>
            </div>
          </div>
        </section>

        <section className="secondary-controls" aria-label="Signal controls">
          <div className="toggle-panel">
            <Toggle
              id="reveal-telemetry"
              checked={reveal}
              onChange={setReveal}
              label="Reveal telemetry"
              description="Turn the invisible pattern into readable numbers."
              tooltip="Shows the hidden signal as readable ternary numbers so you can debug it. The copied signal stays invisible."
            />
          </div>

          <details className="distortion-panel">
            <summary>
              <span className="distortion-icon"><Radio aria-hidden="true" /></span>
              <span className="distortion-summary">
                <strong>Signal distortion</strong>
                <small>Optional alphabet scrambling · <b>Signal offset: {effectiveShift.toString().padStart(2, "0")}</b></small>
              </span>
              <ChevronDown className="distortion-chevron" aria-hidden="true" />
            </summary>
            <div className="distortion-body">
              <p>This makes the ghost pattern harder to guess. Use the same shift or passphrase to decode. <b>It is not real encryption.</b></p>
              <div className="distortion-fields">
                <div>
                  <span className="field-label">
                    <label htmlFor="shift">Shift</label>
                    <InfoTip label="Shift">
                      Shift moves letters around the alphabet. A shift of 3 turns a into d. It hides the pattern, but it is not real encryption.
                    </InfoTip>
                  </span>
                  <div className="input-with-icon">
                    <input
                      id="shift"
                      type="number"
                      min={0}
                      max={25}
                      value={numericShift}
                      disabled={passphrase.length > 0}
                      onChange={(event) => setNumericShift(Math.min(25, Math.max(0, Number(event.target.value))))}
                    />
                    <KeyRound aria-hidden="true" />
                  </div>
                </div>
                <div>
                  <span className="field-label">
                    <label htmlFor="passphrase">Passphrase <i>optional</i></label>
                    <InfoTip label="Passphrase">
                      Your phrase becomes a repeatable shift number. Same phrase, same scramble.
                    </InfoTip>
                  </span>
                  <input
                    id="passphrase"
                    type="password"
                    value={passphrase}
                    onChange={(event) => setPassphrase(event.target.value)}
                    placeholder="Derive an offset from a phrase"
                  />
                </div>
              </div>
              <div className="offset-readout"><span>Signal offset</span><strong>{effectiveShift.toString().padStart(2, "0")}</strong></div>
            </div>
          </details>
        </section>

        {reveal ? <Telemetry blocks={operation.blocks} /> : null}

        <IssuePanel errors={operation.errors} warnings={operation.warnings} />

        <section className={`status-rail status-${operation.tone}`} aria-live="polite">
          <span className="status-orbit"><span /></span>
          <p>{operation.message}</p>
          <span className="status-meta">G3 // LOCAL // OFFSET {effectiveShift.toString().padStart(2, "0")}</span>
        </section>

        <footer className="terminal-footer">
          <span><Sparkles aria-hidden="true" /> Ghost Ternary · Made by Sumer Singh Gill</span>
          <span>Invisible whitespace cipher experiment</span>
        </footer>
      </div>
    </main>
  );
}
