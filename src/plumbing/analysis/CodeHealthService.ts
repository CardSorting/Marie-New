import * as fs from 'fs/promises';
import { getGratitudeMessage, getCelebrationMessage } from '../../prompts';

export interface HealthReport {
    path: string;
    lines: number;
    todos: number;
    anys: number;
    maxDepth: number;
    joyScore: number;
    clutter: {
        consoleLogs: number;
        commentedBlocks: number;
    };
    joyStatus: string;
    tips: string[];
}

export async function checkCodeHealth(path: string): Promise<string> {
    try {
        const content = await fs.readFile(path, 'utf-8');
        const lines = content.split('\n');
        const totalLines = lines.length;
        const todos = (content.match(/TODO|FIXME/g) || []).length;
        const anys = (content.match(/: ANY/gi) || content.match(/: any/g) || []).length;
        const consoleLogs = (content.match(/console\.log/g) || []).length;

        // Naive commented block detection (consecutive // lines > 3 or /* ... */ > 3 lines)
        // For simplicity/robustness in MVP, we'll just check for standard block comments
        const blockComments = (content.match(/\/\*[\s\S]*?\*\//g) || []).filter(c => c.split('\n').length > 2).length;


        // Heuristic: Indentation depth as proxy for complexity
        let maxDepth = 0;
        let currentDepth = 0;
        lines.forEach(line => {
            const spaces = line.search(/\S/);
            if (spaces > -1) {
                // Assuming 4 spaces per indent
                currentDepth = Math.floor(spaces / 4);
                if (currentDepth > maxDepth) maxDepth = currentDepth;
            }
        });

        // --- Calculate Joy Score ---
        // Start at 100
        let joyScore = 100;

        // Deductions
        joyScore -= (anys * 2); // -2 per any
        joyScore -= (todos * 1); // -1 per TODO
        joyScore -= (consoleLogs * 3); // -3 per console.log (clutter!)
        joyScore -= (blockComments * 2); // -2 per big commented block

        if (totalLines > 300) joyScore -= 10;
        if (maxDepth > 4) joyScore -= (maxDepth - 4) * 5; // -5 per extra depth level

        // Cap at 0
        joyScore = Math.max(0, joyScore);


        const tips: string[] = [];
        let joyStatus = getGratitudeMessage();

        if (joyScore >= 95) {
            joyStatus = getCelebrationMessage();
        } else if (joyScore < 80) {
            joyStatus = "Let's tidy this up together. 🧹";
        }

        if (totalLines > 300) {
            tips.push("• This file is getting a bit heavy (> 300 lines). Consider splitting it up to let it breathe.");
        }
        if (consoleLogs > 0) {
            tips.push(`• Found ${consoleLogs} console.log statements. Removing debug code reveals the true logic.`);
        }
        if (blockComments > 0) {
            tips.push(`• Found ${blockComments} large commented-out blocks. If it's not needed, let it go (git has history).`);
        }
        if (todos > 0) {
            tips.push(`• You have ${todos} uncommitted tasks. Identifying them is the first step to completion.`);
        }
        if (anys > 0) {
            tips.push(`• There are ${anys} 'any' types. Giving them specific types brings clarity.`);
        }
        if (maxDepth > 4) {
            tips.push(`• Detected deep nesting (depth: ${maxDepth}). Flattening logic brings peace of mind.`);
        }

        if (tips.length === 0 && joyScore === 100) {
            tips.push("• Perfection. This file sparks pure joy!");
        } else if (tips.length === 0) {
            tips.push("• Looks good, just minor energetic tweaks needed.");
        }

        return JSON.stringify({
            path,
            lines: totalLines,
            todos,
            anys,
            maxDepth,
            joyScore,
            clutter: {
                consoleLogs,
                commentedBlocks: blockComments
            },
            joyStatus,
            tips
        }, null, 2);

    } catch (error: any) {
        return `Could not check health of ${path}: ${error.message}`;
    }
}
