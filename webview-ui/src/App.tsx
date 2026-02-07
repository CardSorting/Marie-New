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

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const messagesListRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Check project health on wake up
    vscode.postMessage({ type: 'getProjectHealth' });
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
    if (toasts.length > 0 && toasts[0].message === message) {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      // Content-aware duration
      const duration = Math.max(3000, message.length * 50 + 1000);
      toastTimerRef.current = setTimeout(() => setToasts([]), duration);
      return;
    }

    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);

    const id = Math.random().toString(36).substring(7);
    setToasts([{ id, message }]);

    const duration = Math.max(3000, message.length * 50 + 1000);
    toastTimerRef.current = setTimeout(() => {
      setToasts([]);
      toastTimerRef.current = null;
    }, duration);
  }

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    setHasUnreadMessages(false)
  }

  const handleScroll = () => {
    if (!messagesListRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = messagesListRef.current
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 100
    setShowScrollButton(!isNearBottom)

    if (isNearBottom) {
      setHasUnreadMessages(false)
    }
  }

  useEffect(() => {
    if (!showScrollButton) {
      scrollToBottom()
    } else {
      // If we are scrolled up and a new message comes in, show the beacon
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
        setMessages(prev => [...prev, {
          role: 'marie',
          text: message.value,
          timestamp: getCurrentTime()
        }]);
        if (message.value.includes('✓') || message.value.includes('✨') || message.value.length < 50) {
          triggerSparkles();
        }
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
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [toasts, messages, settings])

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
        className="messages-list"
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
              />
            ))}
            {marieStatus !== 'idle' && (
              <Message role="marie" variant="thinking" />
            )}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      <ScrollToBottom
        visible={showScrollButton}
        hasUnread={hasUnreadMessages}
        onClick={scrollToBottom}
      />

      <InputArea
        onSend={sendMessage}
        onStop={handleStop}
        disabled={marieStatus !== 'idle' && marieStatus !== 'thinking'}
        isLoading={marieStatus === 'thinking' || marieStatus === 'responding'}
        placeholder={marieStatus === 'thinking' ? "Marie is thinking..." : "Ask Marie... (/help for commands)"}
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
