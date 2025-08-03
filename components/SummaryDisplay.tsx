import React from 'react';
import { MeetingSummary, ActionItem } from '../types';
import { LightBulbIcon, ClipboardListIcon, CheckCircleIcon } from './icons';

interface SummaryDisplayProps {
  summary: MeetingSummary;
}

const SummaryDisplay: React.FC<SummaryDisplayProps> = ({ summary }) => {
  return (
    <div className="space-y-8 animate-fade-in">
      <div>
        <h3 className="text-xl font-bold text-gray-100 mb-3 border-b border-base-700 pb-2">Summary</h3>
        <p className="text-base-300 leading-relaxed">{summary.summary}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-base-800 p-6 rounded-lg shadow-lg">
          <div className="flex items-center mb-4">
            <LightBulbIcon />
            <h3 className="ml-3 text-xl font-semibold text-gray-100">Discussion Highlights</h3>
          </div>
          <ul className="space-y-3">
            {summary.highlights.map((highlight, index) => (
              <li key={index} className="flex items-start">
                <span className="text-brand-primary font-bold mr-2 mt-1">&#8227;</span>
                <span className="text-base-300">{highlight}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-base-800 p-6 rounded-lg shadow-lg">
          <div className="flex items-center mb-4">
            <ClipboardListIcon />
            <h3 className="ml-3 text-xl font-semibold text-gray-100">Action Items</h3>
          </div>
          <ul className="space-y-4">
            {summary.actionItems.length > 0 ? (
              summary.actionItems.map((item: ActionItem, index: number) => (
                <li key={index} className="flex items-start">
                  <div className="flex-shrink-0 mt-1">
                    <CheckCircleIcon />
                  </div>
                  <div className="ml-3">
                    <p className="text-base-200">{item.task}</p>
                    <p className="text-sm text-brand-light font-medium">{item.owner}</p>
                  </div>
                </li>
              ))
            ) : (
                <li className="text-base-400">No action items were identified.</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default SummaryDisplay;