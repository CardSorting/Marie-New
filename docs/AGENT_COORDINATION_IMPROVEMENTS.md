# Agent Coordination & Council Improvements

## Overview

This document summarizes the improvements made to the Marie-Coder agent coordination system and the integration between MarieYOLO and the Council.

## New Components

### 1. AgentCoordination (`src/infrastructure/ai/council/AgentCoordination.ts`)

A sophisticated agent coordination system that manages complex interactions between swarm agents.

**Key Features:**
- **Agent Context Management**: Register agents with priorities, dependencies, and recommended strategies
- **Dependency Resolution**: Topological sort with priority weighting for optimal execution order
- **Conflict Detection**: Automatically detects:
  - Divergent strategies (high entropy scenarios)
  - Circular dependencies between agents
  - Resource contention issues
- **YOLO-Guided Prioritization**: Adjusts agent priorities based on YOLO's strategic guidance
- **Performance Tracking**: Records agent success rates and execution times for adaptive coordination
- **Context Sharing**: Agents can share context via the council blackboard

**Usage:**
```typescript
const coordination = council.getAgentCoordination();

// Register agent contexts
coordination.registerAgentContext('Strategist', {
    priority: 2.0,
    dependencies: [],
    recommendedStrategy: 'EXECUTE'
});

// Calculate optimal execution order
const result = coordination.calculateExecutionOrder(['Strategist', 'Auditor', 'QASRE']);
// Returns: { executionOrder, parallelGroups, conflicts, recommendations }
```

### 2. YOLOCouncilIntegration (`src/infrastructure/ai/council/YOLOCouncilIntegration.ts`)

Deep integration layer between MarieYOLO (the Founder) and the Council of agents.

**Key Features:**
- **YOLO Decision Processing**: Integrates YOLO decisions with council operations
- **Influence Metrics**: Calculates YOLO's influence based on conviction history and trends
- **Override Authority**: When YOLO has high conviction (≥2.5), it can override council decisions
- **Agent Boosting/Suppressing**: Dynamically adjusts agent priorities based on YOLO's strategy
- **Veto Power**: YOLO can veto council decisions when conviction is very high (≥2.7)
- **Swarm Guidance**: Provides execution mode guidance (PARALLEL, SEQUENTIAL, YOLO_LEAD)
- **Analytics**: Tracks YOLO influence over time with trend analysis

**Usage:**
```typescript
// Process YOLO decision
const metrics = council.processYOLODecision(yoloTelemetry);
// Returns: { currentConviction, overrideAuthority, boostedAgents, suppressedAgents, ... }

// Check for veto
const veto = council.shouldYOLOVeto(proposedStrategy, yoloDecision);

// Get swarm guidance
const guidance = council.getSwarmGuidance();
// Returns: { executionMode, activeAgents, deferredAgents, yoloPrecedence }

// Get analytics
const analytics = council.getYOLOAnalytics();
// Returns: { totalOverrides, overrideSuccessRate, avgConviction, trendDirection }
```

## Integration Points

### MarieCouncil Integration

The `MarieCouncil` class now includes:
- `processYOLODecision(decision)`: Process YOLO decisions with full integration
- `getSwarmGuidance()`: Get YOLO-guided swarm execution guidance
- `shouldYOLOVeto(proposedStrategy, yoloDecision)`: Check veto conditions
- `getYOLOAnalytics()`: Get influence analytics
- `getAgentCoordination()`: Access the coordination system

### MarieAgentSwarm Integration

The `MarieAgentSwarm` class now uses:
- Agent coordination for intelligent execution ordering
- YOLO guidance for agent prioritization
- Performance tracking for adaptive coordination
- Conflict detection and resolution

**Enhanced Flow:**
1. YOLO evaluation runs first (Founder sets trajectory)
2. Get swarm guidance from YOLO-Council integration
3. Register agent contexts based on guidance
4. Calculate optimal execution order with coordination
5. Execute agents in parallel groups
6. Record performance metrics
7. Resolve consensus with YOLO authority

## Benefits

1. **Smarter Agent Coordination**: Agents are executed in optimal order based on dependencies and priorities
2. **Conflict Resolution**: Automatic detection and resolution of agent conflicts
3. **YOLO Authority**: Founder agent has proper override capabilities while respecting safety
4. **Adaptive Behavior**: System learns from agent performance and adjusts priorities
5. **Better Observability**: Rich metrics and analytics on agent coordination and YOLO influence
6. **Context Sharing**: Agents can share insights via the blackboard

## Testing

New test file: `tests/test_agent_coordination.ts`

Tests cover:
- Agent coordination basics
- Conflict detection (divergent strategies, circular dependencies)
- YOLO prioritization
- YOLO-Council integration
- YOLO veto power
- Swarm guidance
- Agent performance tracking
- Context sharing
- YOLO influence analytics
- Adaptive coordination

Run tests:
```bash
npx ts-node tests/test_agent_coordination.ts
```

## Architecture

```
MarieAgentSwarm
    ├── MarieYOLO (Founder)
    ├── MarieStrategist
    ├── MarieAuditor
    ├── MarieQASRE
    └── MarieISO9001
            │
            ▼
    MarieCouncil
            │
            ├── YOLOCouncilIntegration
            │       ├── processYOLODecision()
            │       ├── shouldVetoCouncilDecision()
            │       ├── getSwarmGuidance()
            │       └── getInfluenceAnalytics()
            │
            └── AgentCoordination
                    ├── registerAgentContext()
                    ├── calculateExecutionOrder()
                    ├── detectConflicts()
                    ├── resolveConflicts()
                    ├── shareContext()
                    └── recordAgentPerformance()
```

## Future Enhancements

Potential future improvements:
1. Machine learning for agent weight optimization
2. Dynamic agent specialization based on task type
3. Predictive conflict detection using historical patterns
4. Cross-session agent performance persistence
5. Visual dashboard for agent coordination metrics
