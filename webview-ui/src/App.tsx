import { useState, useEffect, useRef } from 'react'
import { Message } from './components/Message'
import { Header } from './components/Header'
import { LettingGoModal } from './components/LettingGoModal'
import { WelcomeScreen } from './components/WelcomeScreen'
import { InputArea } from './components/InputArea'
import { ScrollToBottom } from './components/ScrollToBottom'
import { ConfirmationModal } from './components/ConfirmationModal'
import { SettingsModal } from './components/SettingsModal'
import { SparkleEffect } from './components/SparkleEffect'
import { SproutRitual } from './components/SproutRitual'
import { ProjectVitality } from './components/ProjectVitality'
import { StreamStatus } from './components/StreamStatus'
import type { StreamStage } from './components/StreamStatus'
import { ReasoningStream } from './components/ReasoningStream'
import './App.css'

interface VscodeInterface {
  postMessage(message: any): void;
  setState(state: any): void;
  getState(): any;
}

declare const vscode: VscodeInterface;

interface MessageType {
  role: 'user' | 'marie'
  text: string
  timestamp: string
  variant?: 'default' | 'thinking' | 'tool-call'
  toolName?: string
  toolInput?: any
  diff?: { old: string, new: string }
}



interface Settings {
  apiKey?: string;
  openrouterApiKey?: string;
  aiProvider: 'anthropic' | 'openrouter';
  model: string;
}

type MarieStatus = 'idle' | 'thinking' | 'responding';

type JoyZone = 'joyful' | 'infrastructure' | 'plumbing' | null;

interface ToastType {
  id: string;
  message: string;
  type?: string;
}

type ObjectiveStatus = 'pending' | 'in_progress' | 'completed' | 'blocked';

interface ProgressObjective {
  id: string;
  label: string;
  status: ObjectiveStatus;
  context?: string;
}

interface ProgressUpdatePayload {
  runId: string;
  completionPercent: number;
  activeObjectiveId?: string;
  objectives: ProgressObjective[];
  achieved: string[];
  waitingForApproval?: boolean;
  context?: string;
  elapsedMs: number;
  activeFilePath?: string;
}

interface CheckpointPayload {
  runId: string;
  status: 'awaiting_approval' | 'approved' | 'denied';
  toolName: string;
  summary: {
    what: string;
    why: string;
    impact: string;
  };
}

function App() {
  // Persistence: Load initial state from VS Code
  const initialState = vscode.getState() || {};

  const [messages, setMessages] = useState<MessageType[]>(initialState.messages || [])
  const [marieStatus, setMarieStatus] = useState<MarieStatus>('idle')
  const [showScrollButton, setShowScrollButton] = useState(false)
  const [isClearModalOpen, setIsClearModalOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [settings, setSettings] = useState<Settings>(initialState.settings || {
    aiProvider: 'anthropic',
    model: 'claude-3-5-sonnet-20241022'
  })
  const [toasts, setToasts] = useState<ToastType[]>([])
  const [hasUnreadMessages, setHasUnreadMessages] = useState(false)
  const [activeFile, setActiveFile] = useState('No active file')
  const [joyScore, setJoyScore] = useState(100)
  const [showSparkles, setShowSparkles] = useState(false)
  const [projectHealth, setProjectHealth] = useState<{
    average: number;
    log: { id: string, description: string, timestamp: number, points: number }[];
    clutterCount: number;
    joyfulFiles: number;
    plumbingFiles: number;
    zoningViolations: number;
    migrationAlerts?: { file: string, reason: string }[];
    clusteringAlerts?: { zone: string, fileCount: number, suggestedClusters: string[], reason: string }[];
    isJoyful?: boolean;
  } | null>(null)
  const [showMorningReport, setShowMorningReport] = useState(false)
  const [lettingGoFile, setLettingGoFile] = useState<{ fileName: string, lines: number, fullPath: string } | null>(null)
  const [currentZone, setCurrentZone] = useState<JoyZone>(null)
  const [sproutingFile, setSproutingFile] = useState<{ fileName: string, suggestedPath?: string } | null>(null)
  const [isVitalityOpen, setIsVitalityOpen] = useState(false)

  // Streaming status state
  const [streamStage, setStreamStage] = useState<StreamStage>('idle')
  const [streamStartedAt, setStreamStartedAt] = useState<number | null>(null)
  const [stepCount, setStepCount] = useState(0)
  const [toolCount, setToolCount] = useState(0)
  const [reasoning, setReasoning] = useState('')
  const [currentStepLabel, setCurrentStepLabel] = useState('')
  const [tokenUsage, setTokenUsage] = useState<{
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
    reasoningTokens?: number;
  } | null>(null)
  const [progressObjectives, setProgressObjectives] = useState<ProgressObjective[]>([])
  const [activeObjectiveId, setActiveObjectiveId] = useState<string | undefined>(undefined)
  const [completionPercent, setCompletionPercent] = useState(0)
  const [progressContext, setProgressContext] = useState('')
  const [achievements, setAchievements] = useState<string[]>([])
  const [checkpoint, setCheckpoint] = useState<CheckpointPayload | null>(null)
  const [runError, setRunError] = useState<string | null>(null)
  const [lifecycleStage, setLifecycleStage] = useState<'sprout' | 'bloom' | 'compost' | undefined>();
  const [ritualComplete, setRitualComplete] = useState<boolean>(false);
  const [activeFilePath, setActiveFilePath] = useState<string | undefined>(undefined);
  const [showProgressDetails, setShowProgressDetails] = useState(false);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const progressBufferRef = useRef<ProgressUpdatePayload | null>(null)
  const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const messagesListRef = useRef<HTMLDivElement>(null)
  const activityAreaRef = useRef<HTMLDivElement>(null)
  const isAtBottomRef = useRef(true)

  useEffect(() => {
    // Check project health on wake up
    vscode.postMessage({ type: 'getProjectHealth' });

    // IntersectionObserver for robust bottom tracking
    const observer = new IntersectionObserver(
      ([entry]) => {
        isAtBottomRef.current = entry.isIntersecting;
        if (entry.isIntersecting) {
          setHasUnreadMessages(false);
          setShowScrollButton(false);
        }
      },
      { root: messagesListRef.current, threshold: 0.1 }
    );

    if (messagesEndRef.current) {
      observer.observe(messagesEndRef.current);
    }

    // ResizeObserver for dynamic activity area padding
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const height = entry.contentRect.height;
        document.documentElement.style.setProperty('--activity-area-height', `${height + 20}px`);
      }
    });

    if (activityAreaRef.current) {
      resizeObserver.observe(activityAreaRef.current);
    }

    return () => {
      observer.disconnect();
      resizeObserver.disconnect();
    };
  }, []);

  const triggerSparkles = () => {
    setShowSparkles(true);
    setTimeout(() => setShowSparkles(false), 2000);
  }

  const getHealthClass = () => {
    if (joyScore >= 90) return 'health-high';
    if (joyScore < 60) return 'health-low';
    return '';
  }

  const confirmClearChat = () => {
    setMessages([]);
    setIsClearModalOpen(false);
    setToasts(prev => [...prev, {
      id: Date.now().toString(),
      message: "Chat cleared with gratitude. ✨",
      type: 'success'
    }]);
    triggerSparkles();
  }

  // Save state on changes
  useEffect(() => {
    vscode.setState({ messages, settings });
  }, [messages, settings]);

  const showToast = (message: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToasts(prev => {
      if (prev.length > 0 && prev[0].message === message) {
        return prev;
      }
      const id = Math.random().toString(36).substring(7);
      return [{ id, message }];
    });

    const duration = Math.max(3000, message.length * 50 + 1000);
    toastTimerRef.current = setTimeout(() => {
      setToasts([]);
      toastTimerRef.current = null;
    }, duration);
  }

  const scrollToBottom = (smooth = true) => {
    if (!messagesEndRef.current) return;

    // Use requestAnimationFrame to ensure DOM is ready and reduce layout thrashing
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({
        behavior: smooth ? 'smooth' : 'auto',
        block: 'end'
      });
      setHasUnreadMessages(false);
      isAtBottomRef.current = true;
    });
  }

  const handleScroll = () => {
    if (!messagesListRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = messagesListRef.current

    // Fallback: manual check only if observer isn't enough for button visibility
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 40
    setShowScrollButton(!isNearBottom && !isAtBottomRef.current)
  }

  useEffect(() => {
    // Check if we should auto-scroll
    let shouldScroll = isAtBottomRef.current;

    // Magnetic Snap: If within 100px of bottom, force snap to bottom
    // This handles cases where the user scrolled up slightly but is effectively still "monitoring" the stream
    if (!shouldScroll && messagesListRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = messagesListRef.current;
      if (scrollHeight - scrollTop - clientHeight < 100) {
        shouldScroll = true;
      }
    }

    if (shouldScroll) {
      // Instant scroll during streaming (responding) to prevent jitter
      // Smooth scroll only when the response is complete (idle)
      scrollToBottom(marieStatus === 'idle');
    } else {
      setHasUnreadMessages(true)
    }
  }, [messages, marieStatus])

  const getCurrentTime = () => {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const message = event.data
      if (message.type === 'onResponse') {
        setMarieStatus('idle')
        setStreamStage('done')
        setCurrentStepLabel('Completed')
        setMessages(prev => {
          const lastMsg = prev[prev.length - 1];
          // If we have a streaming message, finalize it
          if (lastMsg && lastMsg.role === 'marie') {
            return [
              ...prev.slice(0, -1),
              {
                ...lastMsg,
                text: message.value,
                timestamp: getCurrentTime()
              }
            ];
          }
          // Fallback if no stream occurred
          return [...prev, {
            role: 'marie',
            text: message.value,
            timestamp: getCurrentTime()
          }];
        });
        if (message.value.includes('✓') || message.value.includes('✨') || message.value.length < 50) {
          triggerSparkles();
        }
      } else if (message.type === 'onStreamUpdate') {
        const chunk = message.value;
        setMarieStatus('responding');
        setMessages(prev => {
          const lastMsg = prev[prev.length - 1];
          if (lastMsg && lastMsg.role === 'marie') {
            return [
              ...prev.slice(0, -1),
              { ...lastMsg, text: lastMsg.text + chunk }
            ];
          } else {
            return [...prev, {
              role: 'marie',
              text: chunk,
              timestamp: getCurrentTime()
            }];
          }
        });
      } else if (message.type === 'onSettings') {
        setSettings(message.value)
      } else if (message.type === 'onToast') {
        showToast(message.value)
      } else if (message.type === 'onActiveFile') {
        const filePath = message.value;
        setActiveFile(filePath);

        // Calculate Zone
        if (filePath.includes('/domain/') || filePath.includes('/core/')) {
          setCurrentZone('joyful');
        } else if (filePath.includes('/infrastructure/') || filePath.includes('/services/')) {
          setCurrentZone('infrastructure');
        } else if (filePath.includes('/plumbing/') || filePath.includes('/utils/')) {
          setCurrentZone('plumbing');
        } else {
          setCurrentZone(null);
        }
      } else if (message.type === 'triggerClear') {
        confirmClearChat()
      } else if (message.type === 'onJoyScore') {
        setJoyScore(message.value.score)
      } else if (message.type === 'onProjectHealth') {
        setProjectHealth(message.value)
        // Show report only if it's the first time in this session
        if (!initialState.hasSeenMorningReport) {
          setShowMorningReport(true);
          vscode.setState({ ...initialState, hasSeenMorningReport: true });
        }
      } else if (message.type === 'requestLettingGo') {
        setLettingGoFile(message.value)
      } else if (message.type === 'onNewFile') {
        setSproutingFile({
          fileName: message.value,
          suggestedPath: message.suggestedPath
        })
        // New streaming event handlers
      } else if (message.type === 'onRunStart') {
        setStreamStartedAt(message.value.timestamp)
        setStreamStage('thinking')
        setStepCount(0)
        setToolCount(0)
        setReasoning('')
        setTokenUsage(null)
        setCurrentStepLabel('Preparing objectives...')
        setRunError(null)
        setCheckpoint(null)
        setLifecycleStage(undefined);
        setRitualComplete(false);
      } else if (message.type === 'onRunComplete') {
        setStreamStage('done')
        setCurrentStepLabel('Completed')
        if (message.value?.steps) {
          setStepCount(message.value.steps)
        }
        if (message.value?.tools !== undefined) {
          setToolCount(message.value.tools)
        }
        if (message.value?.usage) {
          setTokenUsage(message.value.usage)
        }
      } else if (message.type === 'onStageChange') {
        setStreamStage(message.value.stage as StreamStage)
        if (message.value.label) {
          setCurrentStepLabel(message.value.label)
        }
      } else if (message.type === 'onStepUpdate') {
        setStepCount(message.value.step)
        setCurrentStepLabel(message.value.label || '')
      } else if (message.type === 'onReasoningUpdate') {
        setReasoning(prev => prev + message.value)
      } else if (message.type === 'onUsageUpdate') {
        setTokenUsage(message.value)
      } else if (message.type === 'onToolCall') {
        const tool = message.value;
        setToolCount(prev => prev + 1);
        setMessages(prev => [...prev, {
          role: 'marie',
          text: '', // Tool calls don't need text
          timestamp: getCurrentTime(),
          variant: 'tool-call',
          toolName: tool.name,
          toolInput: tool.input,
          diff: tool.diff
        }]);
      } else if (message.type === 'onToolDelta') {
        const delta = message.value;
        setMessages(prev => {
          const lastMsg = prev[prev.length - 1];

          // If the last message is marie's, update it. If not, create a placeholder.
          if (lastMsg && lastMsg.role === 'marie') {
            // Update existing tool-call or transition thinking bubble
            const isTargetMsg = lastMsg.variant === 'tool-call' && (lastMsg.toolName === delta.name || !lastMsg.toolName);

            if (isTargetMsg) {
              return [
                ...prev.slice(0, -1),
                {
                  ...lastMsg,
                  variant: 'tool-call',
                  toolName: delta.name || lastMsg.toolName,
                  toolInput: (lastMsg.toolInput || '') + delta.inputDelta
                }
              ];
            }
          }

          // If we fall through, this is the very first delta of a new tool call sequence
          return [
            ...prev,
            {
              role: 'marie',
              variant: 'tool-call',
              toolName: delta.name,
              toolInput: delta.inputDelta,
              text: '',
              timestamp: getCurrentTime()
            }
          ]
        });
      } else if (message.type === 'onProgressUpdate') {
        const payload = message.value as ProgressUpdatePayload
        progressBufferRef.current = payload;

        if (!progressTimerRef.current) {
          progressTimerRef.current = setTimeout(() => {
            const buffered = progressBufferRef.current;
            if (buffered) {
              setProgressObjectives(buffered.objectives || [])
              setActiveObjectiveId(buffered.activeObjectiveId)
              setCompletionPercent(buffered.completionPercent || 0)
              setProgressContext(buffered.context || '')
              setAchievements(buffered.achieved || [])
              setActiveFilePath(buffered.activeFilePath)
            }
            progressTimerRef.current = null;
          }, 100); // 100ms throttle for visual stability
        }
      } else if (message.type === 'onCheckpointState') {
        const payload = message.value as CheckpointPayload
        setCheckpoint(payload)
      } else if (message.type === 'onRunError') {
        setRunError(message.value?.message || 'Unknown run error')
        setStreamStage('error')
        // Cleanup: ensure no dangling 'executing' states
        setMessages(prev => {
          const lastMsg = prev[prev.length - 1];
          if (lastMsg && lastMsg.role === 'marie' && lastMsg.variant === 'tool-call' && !lastMsg.toolInput) {
            return prev.slice(0, -1);
          }
          return prev;
        });
      } else if (message.type === 'onRitualUpdate') {
        const event = message.value;
        if (event.lifecycleStage) setLifecycleStage(event.lifecycleStage);
        if (event.ritualComplete !== undefined) setRitualComplete(event.ritualComplete);
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [])

  useEffect(() => {
    vscode.postMessage({ type: 'onStatusChange', value: marieStatus });
  }, [marieStatus]);

  const sendMessage = (text: string) => {
    const trimmedText = text.trim();
    if (!trimmedText) return;

    // Slash Commands
    if (trimmedText === '/clear') {
      confirmClearChat();
      return;
    }

    if (trimmedText === '/tidy') {
      setMessages(prev => [...prev, {
        role: 'user',
        text: trimmedText,
        timestamp: getCurrentTime()
      }]);
      vscode.postMessage({ type: 'requestTidy' });
      setMessages(prev => [...prev, {
        role: 'marie',
        text: "Tidying up your file... ✨",
        timestamp: getCurrentTime()
      }]);
      triggerSparkles();
      return;
    }

    if (trimmedText === '/commit') {
      const commitMsg = "Generate a joyful commit message for the staged changes.";
      setMessages(prev => [...prev, {
        role: 'user',
        text: "/commit",
        timestamp: getCurrentTime()
      }]);
      setMarieStatus('thinking');
      vscode.postMessage({ type: 'onMessage', value: commitMsg });
      return;
    }

    if (trimmedText === '/help') {
      setMessages(prev => [...prev, {
        role: 'user',
        text: trimmedText,
        timestamp: getCurrentTime()
      }]);

      setTimeout(() => {
        setMessages(prev => [...prev, {
          role: 'marie',
          text: "**Available Commands:**\n\n- `/tidy` - Format & organize imports\n- `/commit` - Generate a joyful commit message\n- `/clear` - Clear the chat history\n- `/help` - Show this help message",
          timestamp: getCurrentTime()
        }]);
      }, 200);
      return;
    }

    setMessages(prev => [...prev, {
      role: 'user',
      text: trimmedText,
      timestamp: getCurrentTime()
    }])
    setMarieStatus('thinking')
    vscode.postMessage({ type: 'onMessage', value: trimmedText })
  }

  const handleStop = () => {
    if (marieStatus !== 'idle') {
      setMarieStatus('idle')
    }
  }

  const requestClearChat = () => {
    if (messages.length > 0) {
      setIsClearModalOpen(true);
    }
  }

  const handleSaveSettings = (newSettings: Settings) => {
    setSettings(newSettings);
    setIsSettingsOpen(false);
    vscode.postMessage({ type: 'updateSettings', value: newSettings });
  }

  const handleLettingGoConfirm = () => {
    if (lettingGoFile) {
      vscode.postMessage({ type: 'confirmDelete', value: lettingGoFile.fullPath });
      setLettingGoFile(null);
      triggerSparkles(); // Celebrate the release
    }
  }

  return (
    <div className={`app-container ${marieStatus === 'thinking' ? 'marie-pulse' : ''}`}>
      {showSparkles && <SparkleEffect />}

      {/* Sprout Ritual Modal */}
      {sproutingFile && (
        <SproutRitual
          fileName={sproutingFile.fileName}
          suggestedPath={sproutingFile.suggestedPath}
          onConfirm={(intent, finalPath) => {
            vscode.postMessage({
              type: 'plantIntent',
              value: {
                fileName: sproutingFile.fileName,
                intent,
                finalPath: finalPath || sproutingFile.suggestedPath || sproutingFile.fileName
              }
            });
            setSproutingFile(null);
            triggerSparkles();
          }}
          onCancel={() => setSproutingFile(null)}
        />
      )}

      {/* Project Vitality Dashboard */}
      {isVitalityOpen && projectHealth && (
        <ProjectVitality
          health={{
            ...projectHealth,
            clutterCount: projectHealth.clutterCount || 0,
            joyfulFiles: projectHealth.joyfulFiles || 0,
            plumbingFiles: projectHealth.plumbingFiles || 0,
            clusteringAlerts: projectHealth.clusteringAlerts || []
          }}
          onRestore={() => vscode.postMessage({ type: 'onMessage', value: 'Please restore project order. Reason: Manual vitality restoration pulse.' })}
          onSynthesize={() => vscode.postMessage({ type: 'onMessage', value: 'Please synthesize zone manuals.' })}
          onClose={() => setIsVitalityOpen(false)}
        />
      )}

      {/* Morning Report Overlay */}
      {showMorningReport && projectHealth && (
        <div className="morning-report-overlay">
          <div className="morning-report-card staggered-reveal">
            <h2 className="reveal-item-1">Good Morning! ✨</h2>
            <p className="reveal-item-2">Your project has a collective Joy Score of <strong>{projectHealth.average}%</strong>.</p>
            <div className="joy-log-preview reveal-item-3">
              <h3>Recent Tidying Achievements</h3>
              {projectHealth.log.slice(0, 3).map((a: any) => (
                <div key={a.id} className="achievement-item">
                  <span>{a.description}</span>
                </div>
              ))}
            </div>
            <button className="reveal-item-4" onClick={() => setShowMorningReport(false)}>Let's get started</button>
          </div>
        </div>
      )}

      {/* Letting Go Ritual Modal */}
      {lettingGoFile && (
        <LettingGoModal
          fileName={lettingGoFile.fileName}
          lines={lettingGoFile.lines}
          onConfirm={handleLettingGoConfirm}
          onCancel={() => setLettingGoFile(null)}
        />
      )}

      {marieStatus === 'thinking' && (
        <div className={`marie-brain-waves ${getHealthClass()}`}>
          <div className="brain-wave" />
          <div className="brain-wave" />
          <div className="brain-wave" />
        </div>
      )}
      <Header
        onClear={requestClearChat}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenVitality={() => setIsVitalityOpen(true)}
        activeFile={activeFile}
        zone={currentZone}
      />

      {activeFile && (
        <div className="context-pin-overlay">
          <div className="context-pin-chip">
            <span className="pin-icon">📍</span>
            <span className="pin-text">Focused on: {activeFile}</span>
          </div>
        </div>
      )}

      <div
        className={`messages-list ${hasUnreadMessages ? 'has-unread-pulse' : ''}`}
        ref={messagesListRef}
        onScroll={handleScroll}
      >
        {messages.length === 0 ? (
          <WelcomeScreen onAction={sendMessage} />
        ) : (
          <>
            {messages.map((msg, i) => (
              <Message
                key={i}
                role={msg.role}
                text={msg.text}
                timestamp={msg.timestamp}
                variant={msg.variant}
                toolName={msg.toolName}
                toolInput={msg.toolInput}
                diff={msg.diff}
              />
            ))}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Live Activity Area - Consolidation of all status into a slim inline bar with overlay details */}
      <div className={`live-activity-area ${showProgressDetails ? 'detailed' : 'compact'}`} ref={activityAreaRef}>
        {/* Inline Status Bar - Single strip of info */}
        {(streamStage !== 'idle' && streamStage !== 'done') && (
          <div className="inline-status-bar">
            <div className="status-compact-info">
              <StreamStatus
                stage={streamStage}
                startedAt={streamStartedAt ?? null}
                stepCount={stepCount}
                toolCount={toolCount}
                currentStep={currentStepLabel}
                usage={tokenUsage ?? undefined}
                completionPercent={completionPercent}
                lifecycleStage={lifecycleStage}
                ritualComplete={ritualComplete}
                activeFilePath={activeFilePath}
                compact={true}
              />
              {reasoning && !showProgressDetails && (
                <span className="inline-thinking-label">Marie is thinking...</span>
              )}
            </div>

            <div className="status-actions">
              {(progressObjectives.length > 0 || reasoning) && (
                <button
                  className="details-toggle-btn"
                  onClick={() => setShowProgressDetails(!showProgressDetails)}
                >
                  {showProgressDetails ? 'Close Details' : 'View Details'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Overlays - Absolute positioned to avoid pushing chat up */}
        <div className={`activity-overlay-container ${showProgressDetails ? 'visible' : 'hidden'}`}>
          {/* Progress Overlay */}
          {(progressObjectives.length > 0 || checkpoint || runError) && (
            <div className="progress-panel overlay">
              <div className="progress-panel-header">
                <span>Objective Progress</span>
                <span className="progress-percent">{completionPercent}%</span>
              </div>
              {progressContext && <div className="progress-context">{progressContext}</div>}

              {checkpoint && (
                <div className={`checkpoint-banner ${checkpoint.status}`}>
                  <strong>{checkpoint.status.replace('_', ' ').toUpperCase()}:</strong> {checkpoint.summary.what}
                </div>
              )}

              {runError && (
                <div className="checkpoint-banner denied">Error: {runError}</div>
              )}

              {progressObjectives.length > 0 && (
                <ul className="objective-list">
                  {progressObjectives.map(objective => (
                    <li key={objective.id} className={`objective-item ${objective.status} ${activeObjectiveId === objective.id ? 'active' : ''}`}>
                      <span className="objective-label">{objective.label}</span>
                      <span className="objective-state">{objective.status.replace('_', ' ')}</span>
                    </li>
                  ))}
                </ul>
              )}

              {achievements.length > 0 && (
                <div className="achievement-feed">
                  <div className="achievement-title">Achieved</div>
                  <ul>
                    {achievements.slice(-4).map((achievement, idx) => (
                      <li key={`${achievement}-${idx}`}>{achievement}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Reasoning Overlay */}
          {reasoning && (
            <ReasoningStream
              reasoning={reasoning}
              isStreaming={streamStage !== 'idle' && streamStage !== 'done'}
            />
          )}
        </div>
      </div>

      <ScrollToBottom
        visible={showScrollButton}
        hasUnread={hasUnreadMessages}
        onClick={scrollToBottom}
      />

      <InputArea
        onSend={sendMessage}
        onStop={handleStop}
        disabled={marieStatus !== 'idle'}
        isLoading={marieStatus === 'thinking' || marieStatus === 'responding'}
        placeholder={
          marieStatus === 'thinking' ? "Marie is thinking..." :
            marieStatus === 'responding' ? "Marie is responding..." :
              "Ask Marie... (/help for commands)"
        }
      />

      <ConfirmationModal
        isOpen={isClearModalOpen}
        title="Clear Chat History?"
        message="This will remove all messages from the current session. This action cannot be undone."
        onConfirm={confirmClearChat}
        onCancel={() => setIsClearModalOpen(false)}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        initialSettings={settings}
        onSave={handleSaveSettings}
        onCancel={() => setIsSettingsOpen(false)}
      />

      <div className="toast-container">
        {toasts.map(toast => (
          <div key={toast.id} className="toast-item">
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  )
}

export default App
