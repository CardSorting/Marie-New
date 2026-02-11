import * as assert from 'assert';
import { MarieCouncil, CouncilStrategy, CouncilMood } from '../src/infrastructure/ai/council/MarieCouncil';

async function testConsensus() {
    console.log('🧪 Testing Council Consensus...');
    const council = new MarieCouncil();

    // Engine votes EXECUTE
    council.registerVote('Engine', 'EXECUTE', 'Normal flow', 1.0);
    assert.strictEqual(council.getStrategy(), 'EXECUTE');

    // Strategist votes RESEARCH with high confidence
    council.registerVote('Strategist', 'RESEARCH', 'Need more context', 2.0); // High confidence should override
    assert.strictEqual(council.getStrategy(), 'RESEARCH');
    assert.strictEqual(council.getMood(), 'INQUISITIVE');

    console.log('✅ Consensus Test Passed!');
}

async function testMoodTransitions() {
    console.log('🧪 Testing Mood Transitions...');
    const council = new MarieCouncil();

    // Test EUPHORIA via flow
    for (let i = 0; i < 15; i++) {
        council.recordToolExecution('test_tool', 100, true);
    }
    const flow = council.getFlowState();
    console.log(`Current flow: ${flow}`);
    assert.ok(flow > 85);
    assert.strictEqual(council.getMood(), 'EUPHORIA');

    // Test FRICTION via failures
    for (let i = 0; i < 10; i++) {
        council.recordToolExecution('test_tool', 100, false, 'broken.ts');
    }
    console.log(`Flow after failures: ${council.getFlowState()}`);
    assert.ok(council.getFlowState() < 20);
    assert.strictEqual(council.getMood(), 'FRICTION');

    console.log('✅ Mood Transitions Test Passed!');
}

async function testFailurePrediction() {
    console.log('🧪 Testing Failure Prediction...');
    const council = new MarieCouncil();

    // Record some failures on a specific file
    for (let i = 0; i < 2; i++) {
        council.recordToolExecution('write_file', 500, false, 'readonly.ts');
    }

    const prediction = council.predictFailure('write_file', 'readonly.ts');
    console.log(`Prediction: ${prediction}`);
    assert.ok(prediction && prediction.includes('PREDICTED FAILURE'));

    // Register a vote for write_file strategy and see if it's penalized
    council.registerVote('Engine', 'EXECUTE', 'Want to write', 1.0);
    // (Note: we can't easily check the internal weights without exposing lastConsensus or similar)

    console.log('✅ Failure Prediction Test Passed!');
}

async function testRecoveryPatterns() {
    console.log('🧪 Testing Recovery Patterns...');
    const council = new MarieCouncil();

    // Simulate failure followed by success (recovery)
    council.recordToolExecution('write_file', 500, false, 'target.ts');
    council.recordToolExecution('chmod', 100, true, 'target.ts'); // Successful recovery tool

    const patterns = council.getRecoveryPatterns();
    console.log(`Recovery Patterns: ${JSON.stringify(patterns)}`);
    assert.ok(patterns.some(p => p.recoveryTool === 'chmod'));

    const hint = council.getRecoveryHint('write_file', 'target.ts');
    assert.ok(hint && hint.includes('chmod'));

    console.log('✅ Recovery Patterns Test Passed!');
}

async function runAllTests() {
    try {
        await testConsensus();
        await testMoodTransitions();
        await testFailurePrediction();
        await testRecoveryPatterns();
        console.log('\n🌟 ALL COUNCIL TESTS PASSED!');
    } catch (err) {
        console.error('\n❌ TEST SUITE FAILED:');
        console.error(err);
        process.exit(1);
    }
}

runAllTests();
