import React from 'react';
import { DialogueEntry } from '../types';

interface TranscriptionDisplayProps {
  transcription: DialogueEntry[];
}

const TranscriptionDisplay: React.FC<TranscriptionDisplayProps> = ({ transcription }) => {
  return (
    <div className="animate-fade-in">
      <div className="bg-base-800 p-4 sm:p-6 rounded-lg shadow-lg max-h-[60vh] overflow-y-auto space-y-4">
        {transcription.length > 0 ? transcription.map((entry, index) => (
            <div key={index} className="flex flex-col sm:flex-row gap-2 sm:gap-4">
                <p className="font-bold text-brand-light flex-shrink-0 w-full sm:w-28 text-left sm:text-right">{entry.speaker}</p>
                <p className="text-base-300 leading-relaxed break-words flex-1">
                    {entry.dialogue}
                </p>
            </div>
        )) : (
            <p className="text-base-400">No transcription was generated.</p>
        )}
      </div>
    </div>
  );
};

export default TranscriptionDisplay;