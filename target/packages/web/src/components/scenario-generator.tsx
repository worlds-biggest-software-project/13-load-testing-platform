'use client';

import { useState } from 'react';

type SourceType = 'openapi' | 'har' | 'prompt';

export function ScenarioGenerator({
  onGenerated,
}: {
  onGenerated: (script: string) => void;
}) {
  const [source, setSource] = useState<SourceType>('prompt');
  const [prompt, setPrompt] = useState('');
  const [selectedFile, setFile] = useState<File | null>(null);
  const [options, setOptions] = useState({
    language: 'javascript',
    vus: '10',
    duration: '30s',
    thinkTime: '1s',
  });
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  async function handleGenerate() {
    setError('');
    setGenerating(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      onGenerated(`// AI-generated load test script
// Source: ${source}${selectedFile ? ` (${selectedFile.name})` : ''}
// VUs: ${options.vus}, Duration: ${options.duration}
export default function() {
  // Generated script placeholder
}
`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <h3 className="text-sm font-semibold text-gray-700 mb-3">AI Generate</h3>

      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Source</label>
          <div className="flex gap-1">
            {(['prompt', 'openapi', 'har'] as SourceType[]).map((s) => (
              <button
                key={s}
                onClick={() => setSource(s)}
                className={`px-3 py-1 rounded text-xs font-medium transition capitalize ${
                  source === s
                    ? 'bg-brand-100 text-brand-700'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {s === 'openapi' ? 'OpenAPI' : s === 'har' ? 'HAR' : 'Prompt'}
              </button>
            ))}
          </div>
        </div>

        {source === 'prompt' ? (
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Describe your test</label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={4}
              placeholder="e.g. Load test the checkout API with 100 concurrent users..."
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
            />
          </div>
        ) : (
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              Upload {source === 'openapi' ? 'OpenAPI spec' : 'HAR file'}
            </label>
            <input
              type="file"
              accept={source === 'openapi' ? '.json,.yaml,.yml' : '.har,.json'}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="w-full text-sm text-gray-500 file:mr-3 file:rounded-md file:border-0 file:bg-gray-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-gray-700 hover:file:bg-gray-200"
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">VUs</label>
            <input
              type="number"
              value={options.vus}
              onChange={(e) => setOptions({ ...options, vus: e.target.value })}
              className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Duration</label>
            <input
              value={options.duration}
              onChange={(e) => setOptions({ ...options, duration: e.target.value })}
              className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm"
            />
          </div>
        </div>

        {error && <p className="text-xs text-red-600">{error}</p>}

        <button
          onClick={handleGenerate}
          disabled={generating || (source === 'prompt' && !prompt.trim())}
          className="w-full bg-brand-600 text-white rounded-md py-2 text-sm font-medium hover:bg-brand-700 disabled:opacity-50 transition"
        >
          {generating ? 'Generating...' : 'Generate Script'}
        </button>
      </div>
    </div>
  );
}
