'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ScenarioGenerator } from '@/components/scenario-generator';

export default function ScenarioEditorPage() {
  const params = useParams<{ slug: string; id: string }>();
  const [script, setScript] = useState('export default function() {\n  // Your load test script\n}\n');
  const [dirty, setDirty] = useState(false);

  function handleChange(value: string) {
    setScript(value);
    setDirty(true);
  }

  function handleSave() {
    setDirty(false);
  }

  function handleGenerated(generatedScript: string) {
    setScript(generatedScript);
    setDirty(true);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Scenario Editor</h1>
          <p className="text-sm text-gray-500 mt-1">
            Project: {params.slug} / Scenario: {params.id}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleSave}
            disabled={!dirty}
            className="px-4 py-2 rounded-md bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 disabled:opacity-50 transition"
          >
            Save
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="px-4 py-2 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500">JavaScript</span>
              {dirty && <span className="text-xs text-yellow-600">Unsaved changes</span>}
            </div>
            <textarea
              value={script}
              onChange={(e) => handleChange(e.target.value)}
              className="w-full h-[500px] p-4 font-mono text-sm text-gray-800 bg-white resize-none focus:outline-none"
              spellCheck={false}
            />
          </div>
        </div>

        <div>
          <ScenarioGenerator onGenerated={handleGenerated} />
        </div>
      </div>
    </div>
  );
}
