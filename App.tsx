import React, { useState, useCallback, useRef, useEffect } from 'react';
import { MeetingAnalysis, MeetingSummary, DialogueEntry, ActionItem } from './types';
import { generateAnalysisFromMedia } from './services/geminiService';
import FileUpload from './components/FileUpload';
import SummaryDisplay from './components/SummaryDisplay';
import TranscriptionDisplay from './components/TranscriptionDisplay';
import Loader from './components/Loader';
import ErrorMessage from './components/ErrorMessage';
import { RecordIcon, StopIcon, DownloadIcon, DocumentTextIcon } from './components/icons';

declare const jspdf: any;
declare const html2canvas: any;

type Mode = 'upload' | 'record';

const App: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<MeetingAnalysis | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  
  const [mode, setMode] = useState<Mode>('upload');
  const [isRecording, setIsRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleFileSelect = useCallback((selectedFile: File) => {
    setFile(selectedFile);
    setFileName(selectedFile.name);
    setRecordedBlob(null); 
    setResult(null);
    setError(null);
  }, []);

  const startRecording = async () => {
    setError(null);
    setRecordedBlob(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      mediaRecorderRef.current.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setRecordedBlob(audioBlob);
        audioChunksRef.current = [];
        if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
        mediaStreamRef.current?.getTracks().forEach(track => track.stop());
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerIntervalRef.current = window.setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

    } catch (err) {
      console.error("Error accessing microphone:", err);
      setError("Could not access microphone. Please ensure permissions are granted.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setFile(null); 
      setFileName('');
    }
  };

  const handleGenerate = async () => {
    let fileToProcess: File | null = file;
    if (mode === 'record' && recordedBlob) {
        fileToProcess = new File([recordedBlob], `recorded_meeting_${Date.now()}.webm`, { type: recordedBlob.type });
    }

    if (!fileToProcess) {
      setError("Please select a file or record audio first.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setResult(null);

    try {
      const analysisResult = await generateAnalysisFromMedia(fileToProcess);
      setResult(analysisResult);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("An unknown error occurred.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setFileName('');
    setResult(null);
    setError(null);
    setIsLoading(false);
    if (isRecording) stopRecording();
    setRecordedBlob(null);
    setRecordingTime(0);
  };

  const handleDownload = async (format: 'pdf' | 'txt' | 'md' | 'json') => {
    if (!result) return;
    
    const generateFilename = (extension: string) => `meeting-report-${new Date().toISOString().slice(0, 10)}.${extension}`;

    if (format === 'pdf') {
      const reportElement = document.getElementById('report-content');
      if (!reportElement) return;

      const { jsPDF } = jspdf;
      
      // Give a slight background color for canvas capture
      reportElement.style.backgroundColor = '#1e293b'; // base-800
      reportElement.style.padding = '2rem';
      
      const canvas = await html2canvas(reportElement, {
          scale: 2,
          useCORS: true,
      });

      reportElement.style.backgroundColor = ''; // Revert style
      reportElement.style.padding = '';

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      
      const imgProps = pdf.getImageProperties(imgData);
      const imgHeight = (imgProps.height * pdfWidth) / imgProps.width;
      
      let heightLeft = imgHeight;
      let position = 0;
      
      pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
      heightLeft -= pdfHeight;
      
      while (heightLeft > 0) {
          position = -heightLeft;
          pdf.addPage();
          pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
          heightLeft -= pdfHeight;
      }
      
      pdf.save(generateFilename('pdf'));

    } else {
      let content = '';
      let mimeType = '';
      
      const summary = result.summary;
      const transcription = result.transcription;

      const formatTranscription = (format: 'text' | 'markdown') => {
        return transcription
          .map(entry => format === 'markdown' 
            ? `**${entry.speaker}:** ${entry.dialogue}` 
            : `${entry.speaker}: ${entry.dialogue}`
          )
          .join('\n\n');
      }

      if (format === 'json') {
        content = JSON.stringify(result, null, 2);
        mimeType = 'application/json';
      } else if (format === 'md') {
        mimeType = 'text/markdown';
        const summaryContent = `# Meeting Summary\n\n${summary.summary}\n\n## Discussion Highlights\n${summary.highlights.map(h => `* ${h}`).join('\n')}\n\n## Action Items\n${summary.actionItems.length > 0 ? summary.actionItems.map(a => `* **${a.task}** - _Owner: ${a.owner}_`).join('\n') : 'No action items identified.'}`;
        const transcriptionContent = `\n\n# Full Transcription\n\n${formatTranscription('markdown')}`;
        content = summaryContent + transcriptionContent;
      } else { // txt
        mimeType = 'text/plain';
        const summaryContent = `Meeting Summary\n================\n\n${summary.summary}\n\nDiscussion Highlights\n=====================\n${summary.highlights.map(h => `- ${h}`).join('\n')}\n\nAction Items\n============\n${summary.actionItems.length > 0 ? summary.actionItems.map(a => `- ${a.task} (Owner: ${a.owner})`).join('\n') : 'No action items identified.'}`;
        const transcriptionContent = `\n\n\nFull Transcription\n====================\n\n${formatTranscription('text')}`;
        content = summaryContent + transcriptionContent;
      }

      const blob = new Blob([content.trim()], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = generateFilename(format);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
    
    setIsDropdownOpen(false);
  };
  
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
    const secs = (seconds % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  }
  
  const canGenerate = (file || recordedBlob) && !isLoading;

  return (
    <div className="min-h-screen bg-base-900 text-base-100 font-sans flex flex-col items-center p-4 sm:p-6 md:p-10">
      <header className="w-full max-w-5xl text-center mb-8">
        <h1 className="text-4xl sm:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-brand-primary to-brand-secondary">
          AI Meeting Note Assistant
        </h1>
        <p className="mt-2 text-lg text-base-400">
          Record or upload to get a complete meeting analysis.
        </p>
      </header>

      <main className="w-full max-w-5xl bg-base-800/50 rounded-2xl shadow-2xl p-6 sm:p-8 space-y-8">
        {!result && !isLoading && (
            <div className="space-y-6">
                <div className="flex justify-center border-b border-base-700 mb-4">
                    <button onClick={() => setMode('upload')} className={`px-4 py-2 text-lg font-semibold transition-colors duration-200 ${mode === 'upload' ? 'text-brand-light border-b-2 border-brand-light' : 'text-base-400 hover:text-base-200'}`}>Upload File</button>
                    <button onClick={() => setMode('record')} className={`px-4 py-2 text-lg font-semibold transition-colors duration-200 ${mode === 'record' ? 'text-brand-light border-b-2 border-brand-light' : 'text-base-400 hover:text-base-200'}`}>Record Audio</button>
                </div>

                {mode === 'upload' && <FileUpload onFileSelect={handleFileSelect} disabled={isLoading} />}
                
                {mode === 'record' && (
                  <div className="flex flex-col items-center justify-center h-64 border-2 border-dashed rounded-lg border-gray-600 bg-base-800 p-6">
                    {!isRecording && !recordedBlob && (
                      <button onClick={startRecording} disabled={isLoading} className="flex items-center gap-2 px-6 py-3 bg-red-600 text-white font-bold rounded-lg shadow-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-400 transition-all duration-300 disabled:bg-base-600">
                        <RecordIcon /> Start Recording
                      </button>
                    )}
                    {isRecording && (
                      <div className="flex flex-col items-center text-center space-y-4">
                          <div className="flex items-center text-red-400 space-x-2">
                            <span className="relative flex h-3 w-3">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                            </span>
                            <span className="text-xl font-mono">{formatTime(recordingTime)}</span>
                          </div>
                          <button onClick={stopRecording} className="flex items-center gap-2 px-6 py-3 bg-base-600 text-white font-bold rounded-lg hover:bg-base-500 transition-all">
                              <StopIcon /> Stop Recording
                          </button>
                      </div>
                    )}
                    {recordedBlob && !isRecording && (
                      <div className="flex flex-col items-center text-center space-y-4">
                        <p className="text-lg text-green-400">Audio captured ({formatTime(recordingTime)})</p>
                        <p className="text-base-300">Ready to generate analysis.</p>
                        <button onClick={startRecording} disabled={isLoading} className="text-brand-light hover:underline">
                          Record Again
                        </button>
                      </div>
                    )}
                  </div>
                )}
                
                {fileName && mode === 'upload' && (
                    <div className="text-center text-base-300">
                        Selected file: <span className="font-semibold text-brand-light">{fileName}</span>
                    </div>
                )}
                
                <div className="flex justify-center space-x-4 pt-4">
                    <button
                        onClick={handleGenerate}
                        disabled={!canGenerate}
                        className="px-8 py-3 bg-brand-primary text-white font-bold rounded-lg shadow-md hover:bg-brand-dark focus:outline-none focus:ring-2 focus:ring-brand-light focus:ring-opacity-50 transition-all duration-300 disabled:bg-base-600 disabled:cursor-not-allowed disabled:shadow-none"
                    >
                        Generate Analysis
                    </button>
                </div>
            </div>
        )}

        {error && <ErrorMessage message={error} />}

        {isLoading && <Loader message="Generating your meeting analysis... This may take a moment." />}
        
        {result && !isLoading && (
            <div className="space-y-6">
                 <div className="flex justify-between items-center">
                    <h2 className="text-3xl font-bold text-gray-100">Meeting Report</h2>
                    <div className="relative" ref={dropdownRef}>
                      <button
                        onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                        className="flex items-center gap-2 px-4 py-2 bg-base-700 text-base-200 font-semibold rounded-lg hover:bg-base-600 focus:outline-none focus:ring-2 focus:ring-brand-light transition-colors"
                        aria-haspopup="true"
                        aria-expanded={isDropdownOpen}
                      >
                        <DownloadIcon />
                        Download Report
                      </button>
                      {isDropdownOpen && (
                        <div className="origin-top-right absolute right-0 mt-2 w-48 rounded-md shadow-lg bg-base-600 ring-1 ring-black ring-opacity-5 z-20">
                          <div className="py-1" role="menu" aria-orientation="vertical" aria-labelledby="options-menu">
                            <button onClick={() => handleDownload('pdf')} className="w-full text-left flex items-center gap-2 px-4 py-2 text-sm text-base-200 hover:bg-base-500 hover:text-white" role="menuitem">PDF (.pdf)</button>
                            <button onClick={() => handleDownload('md')} className="w-full text-left flex items-center gap-2 px-4 py-2 text-sm text-base-200 hover:bg-base-500 hover:text-white" role="menuitem">Markdown (.md)</button>
                            <button onClick={() => handleDownload('txt')} className="w-full text-left flex items-center gap-2 px-4 py-2 text-sm text-base-200 hover:bg-base-500 hover:text-white" role="menuitem">Text (.txt)</button>
                            <button onClick={() => handleDownload('json')} className="w-full text-left flex items-center gap-2 px-4 py-2 text-sm text-base-200 hover:bg-base-500 hover:text-white" role="menuitem">JSON (.json)</button>
                          </div>
                        </div>
                      )}
                    </div>
                </div>
                <div id="report-content" className="space-y-8">
                    <SummaryDisplay summary={result.summary} />
                    <div className="flex items-center gap-3 border-t border-base-700 pt-8">
                      <DocumentTextIcon />
                      <h2 className="text-2xl font-bold text-gray-100">Full Transcription</h2>
                    </div>
                    <TranscriptionDisplay transcription={result.transcription} />
                </div>
                <div className="flex justify-center border-t border-base-700 pt-8">
                    <button
                        onClick={handleReset}
                        className="px-6 py-2 bg-base-600 text-base-200 font-semibold rounded-lg hover:bg-base-500 focus:outline-none focus:ring-2 focus:ring-base-400 transition-colors duration-300"
                    >
                        Analyze Another
                    </button>
                </div>
            </div>
        )}
      </main>

      <footer className="w-full max-w-5xl text-center mt-8 text-base-500 text-sm">
        <p>Powered by Google Gemini</p>
      </footer>
    </div>
  );
};

export default App;