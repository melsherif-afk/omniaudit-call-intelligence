
export interface CallAnalysis {
  transcription: string;
  customerSentiment: number; // 1-10
  agentPerformanceScore: number; // 1-10
  keySummary: string;
  customerIssue: string;
  agentStrengths: string[];
  agentAreasForImprovement: string[];
  resolved: boolean;
}

export interface ProcessedCall {
  id: string;
  fileName: string;
  fileSize: number;
  duration?: number;
  status: 'pending' | 'processing' | 'completed' | 'error';
  analysis?: CallAnalysis;
  timestamp: string;
}

export interface AuditGroup {
  theme: string;
  callIds: string[];
  commonComplaint: string;
  recommendation: string;
}

export interface AuditReport {
  calls: ProcessedCall[];
  groups: AuditGroup[];
  overallStats: {
    averageSentiment: number;
    averagePerformance: number;
    resolutionRate: number;
    totalCalls: number;
  };
}
