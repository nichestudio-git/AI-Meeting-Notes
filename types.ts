export interface ActionItem {
  task: string;
  owner: string;
}

export interface MeetingSummary {
  summary: string;
  highlights: string[];
  actionItems: ActionItem[];
}

export interface DialogueEntry {
  speaker: string;
  dialogue: string;
}

export interface MeetingAnalysis {
  summary: MeetingSummary;
  transcription: DialogueEntry[];
}
