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
import { LiveActivityArea } from './components/LiveActivityArea'
import { SessionList } from './components/SessionList'
import './App.css'

import { useMarie } from './hooks/useMarie'
import { useScroll } from './hooks/useScroll'

function App() {
  const { state, ui, stream, actions } = useMarie();

  const {
    messagesEndRef,
    messagesListRef,
    showScrollButton,
    hasUnreadMessages,
    scrollToBottom,
    handleScroll
  } = useScroll(state.messages, state.marieStatus);

  const currentSession = state.sessions.find(s => s.id === state.currentSessionId);
  const currentSessionTitle = currentSession?.title || (state.messages.length > 0 ? 'New Chat' : null);

  return (
    <div className={`app-container ${state.marieStatus === 'thinking' ? 'marie-pulse' : ''}`}>
      {ui.showSparkles && <SparkleEffect />}

      {/* Sprout Ritual Modal */}
      {state.sproutingFile && (
        <SproutRitual
          fileName={state.sproutingFile.fileName}
          suggestedPath={state.sproutingFile.suggestedPath}
          onConfirm={(intent, finalPath) => {
            if (state.sproutingFile) {
              vscode.postMessage({
                type: 'plantIntent',
                value: {
                  fileName: state.sproutingFile.fileName,
                  intent,
                  finalPath: finalPath || state.sproutingFile.suggestedPath || state.sproutingFile.fileName
                }
              });
            }
            ui.setSproutingFile(null);
            ui.triggerSparkles();
          }}
          onCancel={() => ui.setSproutingFile(null)}
        />
      )}

      {/* Project Vitality Dashboard */}
      {ui.isVitalityOpen && state.projectHealth && (
        <ProjectVitality
          health={{
            ...state.projectHealth,
            clutterCount: state.projectHealth.clutterCount || 0,
            joyfulFiles: state.projectHealth.joyfulFiles || 0,
            plumbingFiles: state.projectHealth.plumbingFiles || 0,
            clusteringAlerts: state.projectHealth.clusteringAlerts || []
          }}
          onRestore={() => vscode.postMessage({ type: 'onMessage', value: 'Please restore project order. Reason: Manual vitality restoration pulse.' })}
          onSynthesize={() => vscode.postMessage({ type: 'onMessage', value: 'Please synthesize zone manuals.' })}
          onClose={() => ui.setIsVitalityOpen(false)}
        />
      )}

      {/* Morning Report Overlay */}
      {ui.showMorningReport && state.projectHealth && (
        <div className="morning-report-overlay">
          <div className="morning-report-card staggered-reveal">
            <h2 className="reveal-item-1">Good Morning! ✨</h2>
            <p className="reveal-item-2">Your project has a collective Joy Score of <strong>{state.projectHealth.average}%</strong>.</p>
            <div className="joy-log-preview reveal-item-3">
              <h3>Recent Tidying Achievements</h3>
              {state.projectHealth.log.slice(0, 3).map((a: any) => (
                <div key={a.id} className="achievement-item">
                  <span>{a.description}</span>
                </div>
              ))}
            </div>
            <button className="reveal-item-4" onClick={() => ui.setShowMorningReport(false)}>Let's get started</button>
          </div>
        </div>
      )}

      {/* Letting Go Ritual Modal */}
      {state.lettingGoFile && (
        <LettingGoModal
          fileName={state.lettingGoFile.fileName}
          lines={state.lettingGoFile.lines}
          onConfirm={actions.handleLettingGoConfirm}
          onCancel={() => ui.setLettingGoFile(null)}
        />
      )}

      {state.marieStatus === 'thinking' && (
        <div className={`marie-brain-waves ${ui.getHealthClass()}`}>
          <div className="brain-wave" />
          <div className="brain-wave" />
          <div className="brain-wave" />
        </div>
      )}

      <Header
        onNewChat={actions.createNewSession}
        onOpenHistory={() => ui.setIsSessionListOpen(true)}
        activeFile={state.activeFile}
        zone={state.currentZone}
        currentSessionTitle={currentSessionTitle}
      />

      <SessionList
        isOpen={ui.isSessionListOpen}
        onClose={() => ui.setIsSessionListOpen(false)}
        sessions={state.sessions}
        currentId={state.currentSessionId}
        onSelectSession={actions.switchSession}
        onDeleteSession={actions.removeSession}
        onCreateSession={actions.createNewSession}
        onRenameSession={actions.renameSession}
        onTogglePin={actions.togglePinSession}
        onClear={actions.requestClearSession}
        onOpenSettings={() => ui.setIsSettingsOpen(true)}
        onOpenVitality={() => ui.setIsVitalityOpen(true)}
        hasMessages={state.messages.length > 0}
      />

      {state.activeFile && (
        <div className="context-pin-overlay">
          <div className="context-pin-chip">
            <span className="pin-icon">📍</span>
            <span className="pin-text">Focused on: {state.activeFile}</span>
          </div>
        </div>
      )}

      <div
        className={`messages-list ${hasUnreadMessages ? 'has-unread-pulse' : ''}`}
        ref={messagesListRef}
        onScroll={handleScroll}
      >
        {state.messages.length === 0 ? (
          <WelcomeScreen onAction={actions.sendMessage} onNewSession={actions.createNewSession} />
        ) : (
          <>
            {state.messages.map((msg, i) => {
              const prevMsg = i > 0 ? state.messages[i - 1] : null;
              const hideMetadata = !!(prevMsg && prevMsg.role === msg.role && prevMsg.variant !== 'tool-call' && msg.variant !== 'tool-call');

              return (
                <Message
                  key={i}
                  role={msg.role}
                  text={msg.text}
                  timestamp={msg.timestamp}
                  variant={msg.variant}
                  toolName={msg.toolName}
                  toolInput={msg.toolInput}
                  diff={msg.diff}
                  hideMetadata={hideMetadata}
                />
              );
            })}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      <LiveActivityArea
        streamStage={stream.streamStage}
        streamStartedAt={stream.streamStartedAt}
        stepCount={stream.stepCount}
        toolCount={stream.toolCount}
        currentStepLabel={stream.currentStepLabel}
        tokenUsage={stream.tokenUsage}
        completionPercent={stream.completionPercent}
        lifecycleStage={stream.lifecycleStage}
        ritualComplete={stream.ritualComplete}
        activeFilePath={stream.activeFilePath}
        reasoning={stream.reasoning}
        showProgressDetails={stream.showProgressDetails}
        progressObjectives={stream.progressObjectives}
        progressContext={stream.progressContext}
        approvalRequest={stream.approvalRequest}
        checkpoint={stream.checkpoint}
        runError={stream.runError}
        activeObjectiveId={stream.activeObjectiveId}
        achievements={stream.achievements}
        onToggleDetails={() => stream.setShowProgressDetails(!stream.showProgressDetails)}
        onApprovalRespond={stream.handleApprovalRespond}
      />

      <ScrollToBottom
        visible={showScrollButton}
        hasUnread={hasUnreadMessages}
        onClick={() => scrollToBottom(true)}
      />

      <InputArea
        onSend={actions.sendMessage}
        onStop={actions.handleStop}
        disabled={state.marieStatus !== 'idle'}
        isLoading={state.marieStatus === 'thinking' || state.marieStatus === 'responding'}
        placeholder={
          state.marieStatus === 'thinking' ? "Marie is thinking..." :
            state.marieStatus === 'responding' ? "Marie is responding..." :
              "Ask Marie... (/help for commands)"
        }
      />

      <ConfirmationModal
        isOpen={ui.isClearModalOpen}
        title="Clear Session History?"
        message="This will remove all messages from the current session. This action cannot be undone."
        onConfirm={actions.confirmClearSession}
        onCancel={() => ui.setIsClearModalOpen(false)}
      />

      <SettingsModal
        isOpen={ui.isSettingsOpen}
        initialSettings={state.settings}
        onSave={actions.handleSaveSettings}
        onCancel={() => ui.setIsSettingsOpen(false)}
      />

      <div className="toast-container">
        {state.toasts.map(toast => (
          <div key={toast.id} className="toast-item">
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;