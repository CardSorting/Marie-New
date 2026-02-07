export const QUICK_ACTIONS = {
    cherish: {
        prompt: "Please cherish this file. It sparks joy! ❤️",
        icon: 'HeartIcon',
        title: "Cherish File (Sentiment)"
    },
    fold: {
        prompt: "Please fold this file to organize it. 📂",
        icon: 'FoldIcon',
        title: "Fold File (Organize)"
    },
    checklist: {
        prompt: "Generate a tidying checklist for this project. 📝",
        icon: 'ChecklistIcon',
        title: "Tidy Checklist"
    },
    dashboard: {
        prompt: "Show me the Joy Dashboard! 📊",
        icon: 'DashboardIcon',
        title: "Joy Dashboard"
    },
    intention: {
        prompt: "I want to set an intention for this session. 🎯",
        icon: 'IntentionIcon',
        title: "Set Intention"
    }
} as const;

export type QuickActionKey = keyof typeof QUICK_ACTIONS;
