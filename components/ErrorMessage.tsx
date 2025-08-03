import React from 'react';
import { AlertTriangleIcon } from './icons';

interface ErrorMessageProps {
  message: string;
}

const ErrorMessage: React.FC<ErrorMessageProps> = ({ message }) => {
  return (
    <div className="bg-red-900/20 border border-red-500/50 text-red-300 px-4 py-3 rounded-lg relative max-w-2xl mx-auto" role="alert">
        <div className="flex items-center">
            <div className="py-1">
                <AlertTriangleIcon />
            </div>
            <div className="ml-4">
                <strong className="font-bold">An error occurred:</strong>
                <span className="block sm:inline ml-2">{message}</span>
            </div>
        </div>
    </div>
  );
};

export default ErrorMessage;