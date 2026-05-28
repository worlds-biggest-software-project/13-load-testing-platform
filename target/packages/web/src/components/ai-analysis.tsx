'use client';

import { useState } from 'react';

type Finding = {
  category: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  recommendation: string;
};

type AnalysisResult = {
  id: string;
  analysis_type: string;
  findings: Finding[];
  prompt_tokens: number;
  completion_tokens: number;
  created_at: string;
};

const severityStyles: Record<string, string> = {
  critical: 'border-red-200 bg-red-50',
  warning: 'border-yellow-200 bg-yellow-50',
  info: 'border-blue-200 bg-blue-50',
};

const severityBadge: Record<string, string> = {
  critical: 'bg-red-100 text-red-800',
  warning: 'bg-yellow-100 text-yellow-800',
  info: 'bg-blue-100 text-blue-800',
};

export function AIAnalysis({ runId }: { runId: string }) {
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);

  async function requestAnalysis(type: 'summary' | 'regression' | 'all') {
    setLoading(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1'}/runs/${runId}/analyze`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ type }),
        },
      );
      if (res.ok) {
        setAnalysis(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-gray-900">AI Analysis</h2>
        <div className="flex gap-2">
          {(['summary', 'regression', 'all'] as const).map((type) => (
            <button
              key={type}
              onClick={() => requestAnalysis(type)}
              disabled={loading}
              className="px-3 py-1.5 rounded-md border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 capitalize"
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <span className="animate-spin">◌</span> Analyzing...
        </div>
      )}

      {analysis && !loading && (
        <div className="space-y-3">
          {analysis.findings.length === 0 ? (
            <p className="text-sm text-gray-400">No findings to report.</p>
          ) : (
            analysis.findings.map((f, i) => (
              <div key={i} className={`rounded-md border p-4 ${severityStyles[f.severity]}`}>
                <div className="flex items-center gap-2 mb-1">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${severityBadge[f.severity]}`}>
                    {f.severity}
                  </span>
                  <span className="text-xs text-gray-500">{f.category}</span>
                </div>
                <h3 className="font-medium text-gray-900 text-sm">{f.title}</h3>
                <p className="text-sm text-gray-600 mt-1">{f.description}</p>
                <p className="text-sm text-gray-700 mt-2 font-medium">
                  Recommendation: {f.recommendation}
                </p>
              </div>
            ))
          )}
          <p className="text-xs text-gray-400">
            Tokens: {analysis.prompt_tokens} prompt + {analysis.completion_tokens} completion
          </p>
        </div>
      )}

      {!analysis && !loading && (
        <p className="text-sm text-gray-400">Click a button above to run AI analysis on this test run.</p>
      )}
    </div>
  );
}
