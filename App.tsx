
import React, { useState, useCallback, useMemo } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  LineChart, Line, PieChart, Pie, Cell 
} from 'recharts';
import { 
  FileAudio, Upload, Activity, CheckCircle2, AlertCircle, 
  ChevronRight, BarChart3, Users, LayoutDashboard, Download, Trash2, 
  MessageSquare, UserCircle, Settings, LogOut, Search
} from 'lucide-react';
import { ProcessedCall, AuditGroup, AuditReport } from './types';
import { processAudioCall, clusterCalls } from './services/gemini';

const App: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [processedCalls, setProcessedCalls] = useState<ProcessedCall[]>([]);
  const [groups, setGroups] = useState<AuditGroup[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentView, setCurrentView] = useState<'upload' | 'dashboard' | 'report'>('upload');
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64String = (reader.result as string).split(',')[1];
        resolve(base64String);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files);
      setFiles(prev => [...prev, ...newFiles]);
    }
  };

  const startAudit = async () => {
    if (files.length === 0) return;
    
    setIsProcessing(true);
    const initialCalls: ProcessedCall[] = files.map((f, i) => ({
      id: `call-${Date.now()}-${i}`,
      fileName: f.name,
      fileSize: f.size,
      status: 'pending',
      timestamp: new Date().toISOString(),
    }));
    
    setProcessedCalls(initialCalls);
    setCurrentView('dashboard');

    const updatedCalls = [...initialCalls];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const call = updatedCalls[i];
      
      try {
        setProcessedCalls(prev => prev.map(c => c.id === call.id ? { ...c, status: 'processing' } : c));
        const base64 = await fileToBase64(file);
        const analysis = await processAudioCall(base64, file.name);
        
        updatedCalls[i] = {
          ...call,
          status: 'completed',
          analysis
        };
        setProcessedCalls([...updatedCalls]);
      } catch (error) {
        console.error("Error processing call:", error);
        updatedCalls[i] = { ...call, status: 'error' };
        setProcessedCalls([...updatedCalls]);
      }
    }

    // After individual processing, perform clustering
    try {
      const successfulCalls = updatedCalls.filter(c => c.status === 'completed' && c.analysis);
      const transcriptions = successfulCalls.map(c => ({ id: c.id, text: c.analysis!.transcription }));
      
      if (transcriptions.length > 1) {
        const clusterResults = await clusterCalls(transcriptions);
        setGroups(clusterResults);
      }
    } catch (error) {
      console.error("Error clustering calls:", error);
    }

    setIsProcessing(false);
  };

  const overallStats = useMemo(() => {
    const completed = processedCalls.filter(c => c.status === 'completed' && c.analysis);
    if (completed.length === 0) return { averageSentiment: 0, averagePerformance: 0, resolutionRate: 0, totalCalls: 0 };

    const totalSentiment = completed.reduce((acc, c) => acc + (c.analysis?.customerSentiment || 0), 0);
    const totalPerf = completed.reduce((acc, c) => acc + (c.analysis?.agentPerformanceScore || 0), 0);
    const resolvedCount = completed.filter(c => c.analysis?.resolved).length;

    return {
      averageSentiment: +(totalSentiment / completed.length).toFixed(1),
      averagePerformance: +(totalPerf / completed.length).toFixed(1),
      resolutionRate: +((resolvedCount / completed.length) * 100).toFixed(0),
      totalCalls: completed.length
    };
  }, [processedCalls]);

  const chartData = useMemo(() => {
    return processedCalls
      .filter(c => c.status === 'completed')
      .map(c => ({
        name: c.fileName.substring(0, 10),
        sentiment: c.analysis?.customerSentiment || 0,
        performance: c.analysis?.agentPerformanceScore || 0,
      }));
  }, [processedCalls]);

  const selectedCall = useMemo(() => 
    processedCalls.find(c => c.id === selectedCallId), 
  [processedCalls, selectedCallId]);

  const resetAudit = () => {
    setFiles([]);
    setProcessedCalls([]);
    setGroups([]);
    setCurrentView('upload');
    setSelectedCallId(null);
  };

  const downloadPDF = () => {
    window.print();
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {/* Sidebar - Hidden on print */}
      <aside className="w-full md:w-64 bg-slate-900 text-slate-300 flex-shrink-0 flex flex-col no-print">
        <div className="p-6 flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center text-white">
            <Activity size={24} />
          </div>
          <span className="text-xl font-bold text-white tracking-tight">OmniAudit</span>
        </div>
        
        <nav className="flex-1 px-4 space-y-2 mt-4">
          <button 
            onClick={() => setCurrentView('upload')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${currentView === 'upload' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
          >
            <Upload size={20} />
            <span className="font-medium">Upload Calls</span>
          </button>
          <button 
            disabled={processedCalls.length === 0}
            onClick={() => setCurrentView('dashboard')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${processedCalls.length === 0 ? 'opacity-50 cursor-not-allowed' : (currentView === 'dashboard' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800')}`}
          >
            <LayoutDashboard size={20} />
            <span className="font-medium">Audit Console</span>
          </button>
          <button 
            disabled={processedCalls.length === 0}
            onClick={() => setCurrentView('report')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${processedCalls.length === 0 ? 'opacity-50 cursor-not-allowed' : (currentView === 'report' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800')}`}
          >
            <BarChart3 size={20} />
            <span className="font-medium">Analysis Report</span>
          </button>
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="flex items-center gap-3 px-4 py-3">
            <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center">
              <UserCircle size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">Audit Manager</p>
              <p className="text-xs text-slate-500 truncate">Standard Plan</p>
            </div>
            <LogOut size={16} className="cursor-pointer hover:text-white" />
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header - Hidden on print */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-8 no-print">
          <h1 className="text-lg font-semibold text-slate-800 capitalize">
            {currentView === 'upload' ? 'Ingest Recordings' : currentView}
          </h1>
          <div className="flex items-center gap-4">
            {processedCalls.length > 0 && (
              <button 
                onClick={downloadPDF}
                className="flex items-center gap-2 px-4 py-2 bg-slate-800 text-white rounded-lg text-sm font-medium hover:bg-slate-700 transition-colors"
              >
                <Download size={16} />
                Export PDF
              </button>
            )}
            <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
              <Search size={18} />
            </div>
          </div>
        </header>

        {/* Dynamic Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-8">
          {currentView === 'upload' && (
            <div className="max-w-4xl mx-auto space-y-8 no-print">
              <div className="text-center space-y-2">
                <h2 className="text-3xl font-bold text-slate-900">Process Call Center Audits</h2>
                <p className="text-slate-500 max-w-lg mx-auto">Upload audio recordings (MP3/WAV/AAC) to begin AI-powered transcription, sentiment analysis, and agent auditing.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div 
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files) {
                      setFiles(prev => [...prev, ...Array.from(e.dataTransfer.files)]);
                    }
                  }}
                  className="bg-white border-2 border-dashed border-slate-200 rounded-2xl p-12 flex flex-col items-center justify-center text-center space-y-4 hover:border-indigo-400 transition-colors group cursor-pointer relative"
                >
                  <input 
                    type="file" 
                    multiple 
                    accept="audio/*" 
                    onChange={handleFileUpload}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                  <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Upload size={32} />
                  </div>
                  <div>
                    <p className="text-lg font-semibold text-slate-900">Click or drag audio files</p>
                    <p className="text-sm text-slate-500">Maximum file size: 50MB</p>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                  <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="font-semibold text-slate-800">Queue ({files.length})</h3>
                    {files.length > 0 && <button onClick={() => setFiles([])} className="text-xs text-rose-600 hover:underline">Clear All</button>}
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[300px]">
                    {files.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-2">
                        <FileAudio size={40} strokeWidth={1} />
                        <p className="text-sm">No files in queue</p>
                      </div>
                    ) : (
                      files.map((f, i) => (
                        <div key={i} className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg border border-slate-100">
                          <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded flex items-center justify-center">
                            <FileAudio size={20} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">{f.name}</p>
                            <p className="text-xs text-slate-500">{(f.size / 1024 / 1024).toFixed(2)} MB</p>
                          </div>
                          <button onClick={() => setFiles(files.filter((_, idx) => idx !== i))} className="text-slate-400 hover:text-rose-500">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="p-4 border-t border-slate-100">
                    <button 
                      onClick={startAudit}
                      disabled={files.length === 0 || isProcessing}
                      className="w-full py-3 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-indigo-200"
                    >
                      {isProcessing ? 'Initializing AI Engine...' : 'Run Audit Analysis'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {currentView === 'dashboard' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Stats Bar */}
              <div className="lg:col-span-12 grid grid-cols-2 md:grid-cols-4 gap-4 no-print">
                <StatCard label="Total Calls" value={overallStats.totalCalls.toString()} icon={<MessageSquare size={20} />} trend="+4.2%" color="blue" />
                <StatCard label="Avg. Sentiment" value={overallStats.averageSentiment.toString()} icon={<Users size={20} />} trend="+1.1%" color="emerald" />
                <StatCard label="Agent Performance" value={overallStats.averagePerformance.toString()} icon={<Activity size={20} />} trend="-0.5%" color="amber" />
                <StatCard label="Resolution Rate" value={`${overallStats.resolutionRate}%`} icon={<CheckCircle2 size={20} />} trend="+12%" color="indigo" />
              </div>

              {/* Call List */}
              <div className="lg:col-span-4 space-y-4 no-print">
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col h-[700px]">
                  <div className="p-4 border-b border-slate-100">
                    <h3 className="font-bold text-slate-800">Recordings</h3>
                  </div>
                  <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                    {processedCalls.map((call) => (
                      <button 
                        key={call.id}
                        onClick={() => setSelectedCallId(call.id)}
                        className={`w-full p-4 flex items-start gap-4 transition-colors text-left hover:bg-slate-50 ${selectedCallId === call.id ? 'bg-indigo-50 border-r-4 border-indigo-500' : ''}`}
                      >
                        <div className={`mt-1 p-2 rounded-lg ${call.status === 'completed' ? 'bg-emerald-50 text-emerald-600' : call.status === 'processing' ? 'bg-amber-50 text-amber-600 animate-pulse' : 'bg-slate-100 text-slate-400'}`}>
                          {call.status === 'completed' ? <CheckCircle2 size={20} /> : call.status === 'error' ? <AlertCircle size={20} /> : <FileAudio size={20} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-start">
                            <p className="text-sm font-semibold text-slate-900 truncate pr-2">{call.fileName}</p>
                            <span className="text-[10px] uppercase font-bold text-slate-400 bg-slate-100 px-1.5 rounded whitespace-nowrap">{call.status}</span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{new Date(call.timestamp).toLocaleTimeString()}</p>
                          {call.analysis && (
                            <div className="mt-2 flex items-center gap-2">
                              <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full font-medium">S: {call.analysis.customerSentiment}/10</span>
                              <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-medium">P: {call.analysis.agentPerformanceScore}/10</span>
                            </div>
                          )}
                        </div>
                        <ChevronRight size={16} className="text-slate-300 mt-2" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Detail View */}
              <div className="lg:col-span-8 no-print">
                {selectedCall ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <div className="flex justify-between items-start">
                      <div className="space-y-1">
                        <div className="flex items-center gap-3">
                          <h2 className="text-2xl font-bold text-slate-900">{selectedCall.fileName}</h2>
                          {selectedCall.analysis?.resolved && (
                            <span className="bg-emerald-100 text-emerald-700 text-xs font-bold px-2 py-1 rounded uppercase tracking-wider">Resolved</span>
                          )}
                        </div>
                        <p className="text-slate-500 text-sm">Audited on {new Date(selectedCall.timestamp).toLocaleString()}</p>
                      </div>
                      <div className="flex gap-2">
                         <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-center min-w-[80px]">
                           <p className="text-[10px] uppercase font-bold text-slate-400">Sentiment</p>
                           <p className="text-xl font-bold text-indigo-600">{selectedCall.analysis?.customerSentiment || 0}/10</p>
                         </div>
                         <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-center min-w-[80px]">
                           <p className="text-[10px] uppercase font-bold text-slate-400">Agent Score</p>
                           <p className="text-xl font-bold text-amber-600">{selectedCall.analysis?.agentPerformanceScore || 0}/10</p>
                         </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div className="space-y-4">
                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                          <h4 className="text-xs uppercase font-bold text-slate-500 mb-2 flex items-center gap-2">
                            <CheckCircle2 size={14} className="text-emerald-500" />
                            Agent Strengths
                          </h4>
                          <ul className="space-y-2">
                            {selectedCall.analysis?.agentStrengths.map((s, i) => (
                              <li key={i} className="text-sm text-slate-700 flex items-start gap-2">
                                <span className="text-emerald-500 mt-1">•</span> {s}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                          <h4 className="text-xs uppercase font-bold text-slate-500 mb-2 flex items-center gap-2">
                            <AlertCircle size={14} className="text-rose-500" />
                            Opportunities
                          </h4>
                          <ul className="space-y-2">
                            {selectedCall.analysis?.agentAreasForImprovement.map((s, i) => (
                              <li key={i} className="text-sm text-slate-700 flex items-start gap-2">
                                <span className="text-rose-500 mt-1">•</span> {s}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <div>
                          <h4 className="text-xs uppercase font-bold text-slate-400 mb-2">Primary Request</h4>
                          <p className="text-slate-800 font-medium leading-relaxed">{selectedCall.analysis?.customerIssue}</p>
                        </div>
                        <div>
                          <h4 className="text-xs uppercase font-bold text-slate-400 mb-2">Executive Summary</h4>
                          <p className="text-slate-600 text-sm leading-relaxed italic">"{selectedCall.analysis?.keySummary}"</p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs uppercase font-bold text-slate-400">AI Transcription</h4>
                        <button 
                          onClick={() => {
                            if (selectedCall.analysis) {
                               const blob = new Blob([selectedCall.analysis.transcription], { type: 'text/plain' });
                               const url = URL.createObjectURL(blob);
                               const a = document.createElement('a');
                               a.href = url;
                               a.download = `transcription-${selectedCall.fileName}.txt`;
                               a.click();
                            }
                          }}
                          className="text-xs text-indigo-600 hover:underline"
                        >
                          Download Script
                        </button>
                      </div>
                      <div className="p-4 bg-slate-900 text-slate-300 rounded-xl font-mono text-sm leading-relaxed h-[250px] overflow-y-auto whitespace-pre-wrap border border-slate-800">
                        {selectedCall.analysis?.transcription || 'No transcription available.'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-[700px] flex flex-col items-center justify-center text-slate-400 space-y-4 bg-white border border-slate-200 border-dashed rounded-2xl">
                    <div className="p-4 bg-slate-50 rounded-full">
                      <LayoutDashboard size={48} strokeWidth={1} />
                    </div>
                    <p className="text-lg">Select a recording to view detailed audit</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {currentView === 'report' && (
            <div className="max-w-6xl mx-auto space-y-8 animate-in fade-in duration-500">
              <div className="flex items-center justify-between mb-8 no-print">
                <h2 className="text-3xl font-bold text-slate-900">Audit Insights & Trends</h2>
                <div className="flex gap-4">
                  <button onClick={resetAudit} className="px-6 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition-colors">Start New Audit</button>
                </div>
              </div>

              {/* Data Visualization Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 no-print">
                <div className="bg-white p-8 rounded-2xl border border-slate-200">
                   <h3 className="font-bold text-slate-800 mb-6">Sentiment vs Performance</h3>
                   <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="name" fontSize={10} tick={{fill: '#94a3b8'}} />
                          <YAxis domain={[0, 10]} fontSize={10} tick={{fill: '#94a3b8'}} />
                          <Tooltip 
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                          />
                          <Line type="monotone" dataKey="sentiment" stroke="#6366f1" strokeWidth={3} dot={{ r: 4, fill: '#6366f1' }} activeDot={{ r: 6 }} name="Sentiment" />
                          <Line type="monotone" dataKey="performance" stroke="#f59e0b" strokeWidth={3} dot={{ r: 4, fill: '#f59e0b' }} activeDot={{ r: 6 }} name="Performance" />
                        </LineChart>
                      </ResponsiveContainer>
                   </div>
                </div>

                <div className="bg-white p-8 rounded-2xl border border-slate-200">
                   <h3 className="font-bold text-slate-800 mb-6">Audit Resolution Status</h3>
                   <div className="h-[300px] flex items-center justify-center">
                     <div className="relative w-48 h-48">
                        <svg className="w-full h-full transform -rotate-90">
                           <circle cx="96" cy="96" r="80" stroke="#f1f5f9" strokeWidth="16" fill="transparent" />
                           <circle 
                             cx="96" cy="96" r="80" stroke="#10b981" strokeWidth="16" fill="transparent" 
                             strokeDasharray={502.6} 
                             strokeDashoffset={502.6 - (502.6 * overallStats.resolutionRate) / 100}
                             strokeLinecap="round"
                             className="transition-all duration-1000 ease-out"
                           />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                          <span className="text-4xl font-bold text-slate-900">{overallStats.resolutionRate}%</span>
                          <span className="text-xs uppercase text-slate-400 font-bold">Resolved</span>
                        </div>
                     </div>
                   </div>
                </div>
              </div>

              {/* Theme Clusters */}
              <div className="space-y-6 no-print">
                <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  <Activity size={20} className="text-indigo-600" />
                  Intelligent Call Grouping
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {groups.length > 0 ? (
                    groups.map((group, i) => (
                      <div key={i} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                        <div className="flex items-center justify-between mb-4">
                          <h4 className="font-bold text-indigo-600">{group.theme}</h4>
                          <span className="text-xs bg-slate-100 px-2 py-1 rounded-full font-bold text-slate-500">{group.callIds.length} calls</span>
                        </div>
                        <div className="space-y-4">
                          <div>
                            <p className="text-[10px] uppercase font-bold text-slate-400 mb-1">Common Pain Point</p>
                            <p className="text-sm text-slate-700 leading-relaxed">{group.commonComplaint}</p>
                          </div>
                          <div className="pt-4 border-t border-slate-50">
                            <p className="text-[10px] uppercase font-bold text-indigo-400 mb-1">Strategic Recommendation</p>
                            <p className="text-sm text-slate-600 italic">"{group.recommendation}"</p>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-full p-12 text-center bg-white border border-slate-200 border-dashed rounded-2xl text-slate-400">
                      {isProcessing ? 'AI is still clustering similar calls...' : 'Not enough data for thematic clustering.'}
                    </div>
                  )}
                </div>
              </div>

              {/* Printable Report View (Visible only during window.print()) */}
              <div className="print-only p-10 bg-white space-y-12">
                 <div className="flex justify-between items-center border-b-2 border-slate-900 pb-8">
                   <div>
                     <h1 className="text-4xl font-black text-slate-900">OmniAudit Executive Report</h1>
                     <p className="text-slate-500 mt-2">Generated on {new Date().toLocaleDateString()} • AI-Assisted Audit Analysis</p>
                   </div>
                   <div className="text-right">
                     <p className="text-xl font-bold text-indigo-600">Confidential</p>
                     <p className="text-sm text-slate-400">Internal Use Only</p>
                   </div>
                 </div>

                 <div className="grid grid-cols-4 gap-8">
                    <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 text-center">
                       <p className="text-xs font-bold text-slate-400 uppercase mb-1">Total Audits</p>
                       <p className="text-3xl font-black text-slate-900">{overallStats.totalCalls}</p>
                    </div>
                    <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 text-center">
                       <p className="text-xs font-bold text-slate-400 uppercase mb-1">Avg Sentiment</p>
                       <p className="text-3xl font-black text-indigo-600">{overallStats.averageSentiment}/10</p>
                    </div>
                    <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 text-center">
                       <p className="text-xs font-bold text-slate-400 uppercase mb-1">Avg Performance</p>
                       <p className="text-3xl font-black text-amber-600">{overallStats.averagePerformance}/10</p>
                    </div>
                    <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 text-center">
                       <p className="text-xs font-bold text-slate-400 uppercase mb-1">Resolution</p>
                       <p className="text-3xl font-black text-emerald-600">{overallStats.resolutionRate}%</p>
                    </div>
                 </div>

                 <div className="space-y-6">
                    <h2 className="text-2xl font-bold text-slate-900 border-b pb-2">Thematic Clusters</h2>
                    <div className="grid grid-cols-2 gap-8">
                       {groups.map((g, i) => (
                         <div key={i} className="space-y-2 border border-slate-100 p-6 rounded-xl">
                            <h3 className="text-lg font-bold text-indigo-700">{g.theme}</h3>
                            <p className="text-sm text-slate-700"><strong>Complaint:</strong> {g.commonComplaint}</p>
                            <p className="text-sm text-slate-600 italic"><strong>Recommendation:</strong> {g.recommendation}</p>
                         </div>
                       ))}
                    </div>
                 </div>

                 <div className="space-y-6 page-break">
                    <h2 className="text-2xl font-bold text-slate-900 border-b pb-2">Individual Call Audit Trail</h2>
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-100 text-slate-900 font-bold">
                           <th className="p-4 border">Call Identity</th>
                           <th className="p-4 border">Sentiment</th>
                           <th className="p-4 border">Agent Perf.</th>
                           <th className="p-4 border">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {processedCalls.map((call, i) => (
                          <tr key={i} className="border-b">
                             <td className="p-4 border font-medium">{call.fileName}</td>
                             <td className="p-4 border">{call.analysis?.customerSentiment}/10</td>
                             <td className="p-4 border">{call.analysis?.agentPerformanceScore}/10</td>
                             <td className="p-4 border font-bold text-emerald-600">{call.analysis?.resolved ? 'RESOLVED' : 'UNRESOLVED'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                 </div>

                 <div className="text-center text-slate-300 text-xs pt-12">
                    End of OmniAudit Analysis Report. All metrics generated via Google Gemini 3 Flash.
                 </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

// Sub-components
const StatCard: React.FC<{ label: string; value: string; icon: React.ReactNode; trend: string; color: 'blue' | 'amber' | 'emerald' | 'indigo' }> = ({ label, value, icon, trend, color }) => {
  const colorMap = {
    blue: 'bg-blue-50 text-blue-600',
    amber: 'bg-amber-50 text-amber-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    indigo: 'bg-indigo-50 text-indigo-600',
  };

  const isPositive = trend.startsWith('+');

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex justify-between items-start mb-4">
        <div className={`p-2 rounded-lg ${colorMap[color]}`}>{icon}</div>
        <span className={`text-xs font-bold px-2 py-1 rounded-full ${isPositive ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
          {trend}
        </span>
      </div>
      <p className="text-2xl font-bold text-slate-900">{value}</p>
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mt-1">{label}</p>
    </div>
  );
};

export default App;
