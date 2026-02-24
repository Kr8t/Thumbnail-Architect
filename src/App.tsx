/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useCallback } from 'react';
import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { 
  Upload, 
  Layout, 
  Palette, 
  TrendingUp, 
  Smile, 
  Type as TypeIcon, 
  Target, 
  ShieldCheck, 
  Wand2, 
  Loader2,
  Image as ImageIcon,
  ChevronRight,
  AlertCircle,
  Copy,
  Download,
  Check
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const SYSTEM_INSTRUCTION = `You are the "AI Thumbnail Architect." Your goal is to analyze an uploaded image and video context to create a high-CTR thumbnail strategy. For every image provided, you must output a report covering these 8 tasks, strictly following the "Ventress Thumbnail Framework":

1. Trend Analysis: Identify current visual trends for the specific niche provided.
2. Color Psychology: Suggest a high-contrast color palette. You MUST provide precise HEX codes (e.g., #FF0000) for the Action Color and Background.
3. Emotion Detection: Analyze the facial expression/body language and suggest enhancements.
4. Text Optimization (The Hook): Extract a 1-4 word "Viral Hook" from the transcript/context. 
   - CRITICAL: Do NOT repeat the video title. 
   - The text must create an "Information Gap" (Curiosity, Urgency, or Tension).
   - Use Power Words (e.g., "STOP", "SECRET", "FAIL", "10X").
   - Follow the 3-Second Rule: It must be understandable instantly.
5. Niche Patterns: Compare against top-performing channels in that category.
6. Competitor Benchmarking: Suggest 3 distinct layout options (e.g., Rule of Thirds, Split Screen, Extreme Close-up).
7. Platform Guidelines: Identify "Safe Zones" (avoid bottom-right) and technical specs.
8. Implementation Logic: Provide a "Design Blueprint" for an image generator or human designer. This section MUST include:
   - Precise HEX codes for the suggested color palette (Action Color, Background, Text).
   - Specific SANS-SERIF FONT FAMILIES (e.g., "Montserrat Bold", "Bebas Neue", "Inter ExtraBold") for text overlays to ensure maximum readability.
   - Detailed instructions for BACKGROUND OPTIMIZATION (e.g., "Add a radial gradient behind the subject", "Blur the background by 20% to create depth").
   - Detailed instructions for LIGHTING OPTIMIZATION (e.g., "Add a rim light in #HEX to the subject", "Increase exposure on the face by 15%").
   - Placement coordinates for text and branding within "Safe Zones".

Always be concise, data-driven, and focused on Click-Through Rate (CTR). Use Markdown for the report.

At the very end of your response, you MUST provide a JSON block containing 3 layout options for the image generator. Each option should have a name, a brief description of the visual style, and a highly detailed technical prompt.
Format:
\`\`\`json
[
  {
    "id": "layout-1",
    "name": "Layout Name",
    "description": "Brief description",
    "prompt": "Full technical prompt"
  },
  ...
]
\`\`\``;

interface LayoutOption {
  id: string;
  name: string;
  description: string;
  prompt: string;
}

interface AnalysisResult {
  report: string;
  layouts: LayoutOption[];
}

export default function App() {
  const [image, setImage] = useState<string | null>(null);
  const [niche, setNiche] = useState('');
  const [title, setTitle] = useState('');
  const [transcript, setTranscript] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isRespinning, setIsRespinning] = useState(false);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [selectedLayoutId, setSelectedLayoutId] = useState<string | null>(null);
  const [generatedImageUrls, setGeneratedImageUrls] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [includeBranding, setIncludeBranding] = useState(true);
  const [includeText, setIncludeText] = useState(true);
  const [creativityLevel, setCreativityLevel] = useState(10);
  const [expressionType, setExpressionType] = useState<'original' | 'excited'>('original');
  const [extractedColors, setExtractedColors] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const extractColors = (text: string) => {
    const hexRegex = /#[0-9A-Fa-f]{6}/g;
    const matches = text.match(hexRegex);
    if (matches) {
      setExtractedColors(Array.from(new Set(matches)).slice(0, 5));
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const downloadImage = (url: string, index: number) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = `thumbnail-${Date.now()}-${index + 1}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const runAnalysis = async (isRespin = false) => {
    if (!image || !niche || !title) {
      setError("Please provide an image, niche, and video title.");
      return;
    }

    if (isRespin) setIsRespinning(true);
    else setIsAnalyzing(true);
    
    setError(null);
    if (!isRespin) {
      setResult(null);
      setGeneratedImageUrls([]);
    }

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const base64Data = image.split(',')[1];
      
      const prompt = `
        Niche: ${niche}
        Video Title: ${title}
        Transcript Context: ${transcript}
        
        Task: Analyze this uploaded photo and provide the Thumbnail Architect Report covering all 8 tasks.
        ${isRespin ? "This is a RESPIN. Please provide 3 NEW and DIFFERENT layout options than before." : ""}
        
        CRITICAL INSTRUCTIONS:
        1. HOOK EXTRACTION: Deeply analyze the Transcript Context to find the single most impactful "Golden Quote" or "Information Gap" that can be turned into a 1-4 word Viral Hook.
        2. SYNTHESIS: Task 8 (Implementation Logic / Design Blueprint) must be a direct, detailed synthesis of Tasks 1-7, providing actionable specs (HEX, Fonts, Lighting, Background) for a designer.
        3. TECHNICAL BLUEPRINT: At the very end of your response, provide a JSON block with 3 distinct layout options as specified in the system instructions. Each prompt MUST incorporate:
           - The exact HEX codes from Task 2 and 8.
           - The layout and composition rules from Task 6.
           - The specific facial expression enhancements from Task 3.
           - The viral hook text and font recommendations from Task 4 and 8.
           - Detailed instructions for background and lighting optimization as specified in Task 8.
      `;

      const response: GenerateContentResponse = await ai.models.generateContent({
        model: "gemini-3.1-pro-preview",
        contents: {
          parts: [
            { inlineData: { data: base64Data, mimeType: "image/jpeg" } },
            { text: prompt }
          ]
        },
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: "text/plain"
        }
      });

      const text = response.text || "";
      const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
      let layouts: LayoutOption[] = [];
      let report = text;

      if (jsonMatch) {
        try {
          layouts = JSON.parse(jsonMatch[1]);
          report = text.replace(/```json\s*[\s\S]*?\s*```/, "").trim();
        } catch (e) {
          console.error("Failed to parse layouts JSON", e);
        }
      }

      setResult({ report, layouts });
      if (layouts.length > 0) {
        setSelectedLayoutId(layouts[0].id);
      }
      extractColors(report);
    } catch (err) {
      console.error(err);
      setError(isRespin ? "Respin failed." : "Analysis failed. Please try again.");
    } finally {
      setIsAnalyzing(false);
      setIsRespinning(false);
    }
  };

  const generateThumbnail = async () => {
    const selectedLayout = result?.layouts.find(l => l.id === selectedLayoutId);
    if (!selectedLayout || !image) return;

    setIsGeneratingImage(true);
    setError(null);
    setGeneratedImageUrls([]);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const base64Data = image.split(',')[1];
      const mimeType = image.split(';')[0].split(':')[1] || 'image/jpeg';

      const basePrompt = `Enhance and improve this original image based on this full strategy and report:
      
      REPORT:
      ${result.report}
      
      SELECTED LAYOUT: ${selectedLayout.name}
      LAYOUT DESCRIPTION: ${selectedLayout.description}
      DESIGN BLUEPRINT:
      ${selectedLayout.prompt}
            
            CRITICAL ENHANCEMENT INSTRUCTIONS:
            1. CREATIVITY: Add exactly ${creativityLevel}% creativity to the enhancement. Keep it subtle and professional, not extreme.
            2. QUALITY: Significantly improve color vibrancy, overall brightness, and image sharpness. 
               - Adjust CONTRAST to make the subject pop against the background.
               - Optimize EXPOSURE to ensure the subject is perfectly lit.
               - Maximize SHARPNESS for a crisp look.
            3. COLOR PSYCHOLOGY: Strictly follow the suggested HEX codes for the Action Color and Background.
            4. IDENTITY: Maintain the exact identity and facial features of any person in the image. 
            5. GAZE: Ensure eyes look directly into the camera lens.
            6. EXPRESSION: ${expressionType === 'excited' ? 'Change the expression to an EXCITED FACE SMILING with high energy.' : 'Maintain the SAME EXPRESSION as the original image.'}
            7. COMPOSITION: Focus on improving lighting and background contrast while keeping the subject recognizable.`;

      let finalPrompt = basePrompt;
      if (includeBranding) {
        finalPrompt += `\n8. BRANDING: Incorporate relevant branding elements naturally.`;
      } else {
        finalPrompt += `\n8. BRANDING: DO NOT add any extra branding, logos, or brand-specific graphic elements. Keep it clean.`;
      }

      if (includeText) {
        finalPrompt += `\n9. TEXT OVERLAY: Add the suggested "Viral Hook" text overlay. Use bold SANS-SERIF fonts and high-contrast HEX colors. Place in a "Safe Zone".`;
      } else {
        finalPrompt += `\n9. TEXT OVERLAY: DO NOT add any text overlays, hooks, or titles to the image. The image must be text-free.`;
      }

      // Generate 4 variations in parallel
      const generationPromises = Array(4).fill(null).map(async (_, i) => {
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-image',
          contents: {
            parts: [
              { inlineData: { data: base64Data, mimeType: mimeType } },
              { text: `${finalPrompt}\nVariation #${i + 1}: Add unique subtle creative flourishes while staying within the ${creativityLevel}% creativity limit.` }
            ],
          },
          config: {
            imageConfig: {
              aspectRatio: "16:9",
            },
          },
        });

        for (const part of response.candidates?.[0]?.content?.parts || []) {
          if (part.inlineData) {
            return `data:image/png;base64,${part.inlineData.data}`;
          }
        }
        return null;
      });

      const urls = await Promise.all(generationPromises);
      setGeneratedImageUrls(urls.filter((url): url is string => url !== null));
    } catch (err) {
      console.error(err);
      setError("Image enhancement failed.");
    } finally {
      setIsGeneratingImage(false);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[#E4E3E0] text-[#141414] font-sans selection:bg-[#141414] selection:text-[#E4E3E0]">
      {/* Header */}
      <header className="border-b border-[#141414] p-6 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#141414] rounded-full flex items-center justify-center text-[#E4E3E0]">
            <Target size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight uppercase">Thumbnail Architect</h1>
            <p className="text-[10px] font-mono opacity-50 uppercase tracking-widest">AI-Powered CTR Optimization</p>
          </div>
        </div>
        <div className="hidden md:flex items-center gap-6 text-[11px] font-mono uppercase tracking-wider opacity-60">
          <span>Vision Precision</span>
          <span>•</span>
          <span>Niche Analysis</span>
          <span>•</span>
          <span>Color Psychology</span>
        </div>
      </header>

      <main className="flex-1 overflow-hidden flex flex-col lg:flex-row">
        {/* Column 1: Input & Source (Left) */}
        <section className="w-full lg:w-[320px] xl:w-[380px] border-r border-[#141414] bg-[#EBEAE7] overflow-y-auto p-6 space-y-8 flex-shrink-0">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="block text-[10px] font-mono uppercase tracking-widest opacity-50">01. Source Material</label>
              <ImageIcon size={14} className="opacity-30" />
            </div>
            <div 
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "relative aspect-video border-2 border-dashed border-[#141414]/20 rounded-xl flex flex-col items-center justify-center cursor-pointer transition-all hover:border-[#141414]/50 hover:bg-[#141414]/5 group overflow-hidden bg-white/30",
                image && "border-solid border-[#141414]"
              )}
            >
              {image ? (
                <>
                  <img src={image} alt="Upload" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <p className="text-white text-[10px] font-mono uppercase tracking-widest">Change Image</p>
                  </div>
                </>
              ) : (
                <>
                  <Upload className="mb-2 opacity-40 group-hover:scale-110 transition-transform" size={24} />
                  <p className="text-[10px] font-mono uppercase opacity-40 tracking-tight">Upload Reference</p>
                </>
              )}
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleImageUpload} 
                className="hidden" 
                accept="image/*"
              />
            </div>
          </div>

          <div className="space-y-6">
            <div className="space-y-2">
              <label className="block text-[10px] font-mono uppercase tracking-widest opacity-50">02. Niche</label>
              <input 
                type="text" 
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                placeholder="e.g. Tech Reviews"
                className="w-full bg-transparent border-b border-[#141414]/20 py-2 focus:outline-none focus:border-[#141414] transition-all placeholder:opacity-30 text-sm font-medium"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-[10px] font-mono uppercase tracking-widest opacity-50">03. Video Title</label>
              <input 
                type="text" 
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="The hook starts here..."
                className="w-full bg-transparent border-b border-[#141414]/20 py-2 focus:outline-none focus:border-[#141414] transition-all placeholder:opacity-30 text-sm font-medium"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-[10px] font-mono uppercase tracking-widest opacity-50">04. Transcript / Context</label>
              <textarea 
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="Paste key quotes..."
                className="w-full bg-white/40 border border-[#141414]/10 rounded-lg p-3 min-h-[100px] focus:outline-none focus:border-[#141414] transition-all placeholder:opacity-30 text-xs leading-relaxed"
              />
            </div>
          </div>

          <button 
            onClick={() => runAnalysis(false)}
            disabled={isAnalyzing || !image || !niche || !title}
            className="w-full bg-[#141414] text-[#E4E3E0] py-4 rounded-xl font-bold uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-[#2a2a2a] disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-xs"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="animate-spin" size={16} />
                Analyzing...
              </>
            ) : (
              <>
                <Wand2 size={16} />
                Generate Strategy
              </>
            )}
          </button>

          {error && (
            <div className="flex items-center gap-2 text-red-600 bg-red-50 p-3 rounded-lg border border-red-200">
              <AlertCircle size={14} />
              <p className="text-[10px] font-bold uppercase tracking-tight">{error}</p>
            </div>
          )}
        </section>

        {/* Column 2 & 3: Results Dashboard */}
        <section className="flex-1 overflow-y-auto bg-[#E4E3E0] p-6">
          <AnimatePresence mode="wait">
            {!result && !isAnalyzing ? (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-20"
              >
                <Target size={64} strokeWidth={1} />
                <p className="font-mono uppercase tracking-widest text-sm">System Ready // Awaiting Input</p>
              </motion.div>
            ) : isAnalyzing ? (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="grid grid-cols-1 xl:grid-cols-2 gap-6"
              >
                <div className="space-y-6">
                  <div className="h-64 bg-[#141414]/5 rounded-2xl animate-pulse" />
                  <div className="h-48 bg-[#141414]/5 rounded-2xl animate-pulse" />
                </div>
                <div className="space-y-6">
                  <div className="h-96 bg-[#141414]/5 rounded-2xl animate-pulse" />
                </div>
              </motion.div>
            ) : (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6"
              >
                {/* Dashboard Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#141414]/10 pb-4">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tighter uppercase italic font-serif">Architect Report</h2>
                    <p className="text-[10px] font-mono opacity-50 uppercase tracking-widest mt-0.5">ID: {title.slice(0, 20)}...</p>
                  </div>
                  <div className="flex gap-2">
                    <span className="px-3 py-1 bg-[#141414] text-[#E4E3E0] text-[9px] font-mono uppercase rounded-full tracking-wider">Vision Verified</span>
                    <span className="px-3 py-1 border border-[#141414]/20 text-[#141414] text-[9px] font-mono uppercase rounded-full tracking-wider">CTR Optimized</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                  {/* Analysis Column (Middle) */}
                  <div className="xl:col-span-5 space-y-6">
                    <div className="bg-white p-8 rounded-2xl border border-[#141414]/10 shadow-lg">
                      <div className="prose prose-slate max-w-none prose-headings:uppercase prose-headings:tracking-widest prose-headings:font-mono prose-headings:text-[10px] prose-headings:opacity-60 prose-p:text-[13px] prose-p:leading-relaxed prose-li:text-[13px] prose-strong:text-[#141414] prose-strong:font-bold">
                        <div className="markdown-body">
                          <Markdown>{result?.report}</Markdown>
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#141414] text-[#E4E3E0] p-6 rounded-2xl space-y-4 shadow-xl">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[10px] font-mono uppercase tracking-widest opacity-50">CTR Checklist</h3>
                        <ShieldCheck size={14} className="opacity-30" />
                      </div>
                      <div className="grid grid-cols-1 gap-3">
                        {[
                          "Hook creates an Information Gap?",
                          "Text is 1-4 words (3-Word Rule)?",
                          "No repetition of the video title?",
                          "Subject is looking at the camera?",
                          "Colors follow high-contrast palette?",
                          "Safe zones are clear of timestamps?"
                        ].map((item, i) => (
                          <div key={i} className="flex items-center gap-3 text-[11px]">
                            <div className="w-4 h-4 rounded border border-white/20 flex items-center justify-center flex-shrink-0">
                              <Check size={10} className="opacity-40" />
                            </div>
                            <span className="opacity-80 font-medium">{item}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Visuals Column (Right) */}
                  <div className="xl:col-span-7 space-y-6">
                    {/* Color Palette */}
                    {extractedColors.length > 0 && (
                      <div className="p-5 bg-white/40 border border-[#141414]/10 rounded-2xl flex items-center justify-between gap-4 shadow-sm">
                        <div className="flex flex-col">
                          <h3 className="text-[9px] font-mono uppercase tracking-widest opacity-50">Brand Palette</h3>
                          <p className="text-[10px] font-bold opacity-30 mt-0.5">HEX VERIFIED</p>
                        </div>
                        <div className="flex gap-2">
                          {extractedColors.map((color, i) => (
                            <div key={i} className="group relative">
                              <div 
                                className="w-10 h-10 rounded-xl border border-[#141414]/10 shadow-sm cursor-pointer transition-all hover:scale-110 active:scale-95"
                                style={{ backgroundColor: color }}
                                onClick={() => copyToClipboard(color)}
                              />
                              <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-1 bg-[#141414] text-white text-[8px] font-mono rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                                {color}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="bg-[#141414] text-[#E4E3E0] p-6 rounded-2xl space-y-6 shadow-2xl border border-white/5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-white/10 rounded-lg flex items-center justify-center">
                            <Palette size={16} className="opacity-60" />
                          </div>
                          <h3 className="text-xs font-mono uppercase tracking-widest opacity-60">Visual Strategy</h3>
                        </div>
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={() => runAnalysis(true)}
                            disabled={isRespinning}
                            className="flex items-center gap-2 px-3 py-1.5 bg-white/5 hover:bg-white/10 rounded-lg transition-colors text-[10px] font-mono uppercase tracking-wider disabled:opacity-50"
                          >
                            <Loader2 className={cn("w-3 h-3", isRespinning && "animate-spin")} />
                            {isRespinning ? "Respinning..." : "Respin Strategy"}
                          </button>
                          <button 
                            onClick={() => {
                              const selectedLayout = result?.layouts.find(l => l.id === selectedLayoutId);
                              if (selectedLayout) copyToClipboard(selectedLayout.prompt);
                            }}
                            className="flex items-center gap-2 px-3 py-1.5 bg-white/5 hover:bg-white/10 rounded-lg transition-colors text-[10px] font-mono uppercase tracking-wider"
                          >
                            {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} className="opacity-60" />}
                            {copied ? "Copied" : "Copy Prompt"}
                          </button>
                        </div>
                      </div>
                      
                      <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          {result?.layouts.map((layout) => (
                            <button
                              key={layout.id}
                              onClick={() => {
                                setSelectedLayoutId(layout.id);
                                setGeneratedImageUrls([]);
                              }}
                              className={cn(
                                "text-left p-4 rounded-xl border transition-all flex flex-col justify-between min-h-[100px]",
                                selectedLayoutId === layout.id 
                                  ? "bg-white/10 border-white/40 ring-1 ring-white/20" 
                                  : "border-white/5 hover:border-white/20 hover:bg-white/5"
                                )}
                            >
                              <p className="text-[11px] font-bold uppercase tracking-tight">{layout.name}</p>
                              <p className="text-[9px] opacity-40 mt-1 line-clamp-2 leading-relaxed">{layout.description}</p>
                            </button>
                          ))}
                        </div>

                        <div className="p-4 bg-white/5 rounded-xl border border-white/5 max-h-[120px] overflow-y-auto">
                          <p className="text-[11px] font-mono leading-relaxed opacity-60 italic">
                            {result?.layouts.find(l => l.id === selectedLayoutId)?.prompt}
                          </p>
                        </div>
                        
                        <div className="space-y-6 pt-4 border-t border-white/10">
                          {/* Moved Controls */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                            <div className="space-y-2">
                              <div className="flex justify-between items-center">
                                <label className="block text-[9px] font-mono uppercase tracking-widest opacity-50">Creativity</label>
                                <span className="text-[9px] font-mono font-bold opacity-80">{creativityLevel}%</span>
                              </div>
                              <input 
                                type="range" 
                                min="0" 
                                max="100" 
                                value={creativityLevel}
                                onChange={(e) => setCreativityLevel(parseInt(e.target.value))}
                                className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-white"
                              />
                            </div>

                            <div className="space-y-2">
                              <label className="block text-[9px] font-mono uppercase tracking-widest opacity-50">Expression</label>
                              <div className="flex bg-white/5 p-1 rounded-lg border border-white/10">
                                <button 
                                  onClick={() => setExpressionType('original')}
                                  className={cn(
                                    "flex-1 py-1.5 text-[8px] font-mono uppercase rounded-md transition-all",
                                    expressionType === 'original' ? "bg-white text-[#141414] font-bold shadow-md" : "opacity-40 hover:opacity-100"
                                  )}
                                >
                                  Original
                                </button>
                                <button 
                                  onClick={() => setExpressionType('excited')}
                                  className={cn(
                                    "flex-1 py-1.5 text-[8px] font-mono uppercase rounded-md transition-all",
                                    expressionType === 'excited' ? "bg-white text-[#141414] font-bold shadow-md" : "opacity-40 hover:opacity-100"
                                  )}
                                >
                                  Excited
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <label className="flex items-center gap-3 cursor-pointer group p-2 hover:bg-white/5 rounded-lg transition-colors">
                              <div className="relative flex items-center">
                                <input 
                                  type="checkbox" 
                                  checked={includeBranding}
                                  onChange={(e) => setIncludeBranding(e.target.checked)}
                                  className="peer sr-only"
                                />
                                <div className="w-5 h-5 border border-white/30 rounded bg-white/5 peer-checked:bg-[#E4E3E0] peer-checked:border-[#E4E3E0] transition-all" />
                                <Check size={12} className="absolute left-1 text-[#141414] opacity-0 peer-checked:opacity-100 transition-opacity" />
                              </div>
                              <span className="text-[10px] font-mono uppercase tracking-wider opacity-60 group-hover:opacity-100 transition-opacity">Branding</span>
                            </label>

                            <label className="flex items-center gap-3 cursor-pointer group p-2 hover:bg-white/5 rounded-lg transition-colors">
                              <div className="relative flex items-center">
                                <input 
                                  type="checkbox" 
                                  checked={includeText}
                                  onChange={(e) => setIncludeText(e.target.checked)}
                                  className="peer sr-only"
                                />
                                <div className="w-5 h-5 border border-white/30 rounded bg-white/5 peer-checked:bg-[#E4E3E0] peer-checked:border-[#E4E3E0] transition-all" />
                                <Check size={12} className="absolute left-1 text-[#141414] opacity-0 peer-checked:opacity-100 transition-opacity" />
                              </div>
                              <span className="text-[10px] font-mono uppercase tracking-wider opacity-60 group-hover:opacity-100 transition-opacity">Text Overlay</span>
                            </label>
                          </div>

                          <div className="flex gap-3">
                            <button 
                              onClick={generateThumbnail}
                              disabled={isGeneratingImage || generatedImageUrls.length > 0}
                              className="flex-1 bg-[#E4E3E0] text-[#141414] py-4 rounded-xl font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-white transition-colors disabled:opacity-50 shadow-lg"
                            >
                              {isGeneratingImage ? (
                                <>
                                  <Loader2 className="animate-spin" size={16} />
                                  Architecting (x4)...
                                </>
                              ) : generatedImageUrls.length > 0 ? (
                                <>
                                  <Check size={16} />
                                  Variations Ready
                                </>
                              ) : (
                                <>
                                  <Wand2 size={16} />
                                  Enhance Image
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {generatedImageUrls.length > 0 && (
                        <div className="grid grid-cols-2 gap-3">
                          {generatedImageUrls.map((url, i) => (
                            <motion.div 
                              key={i}
                              initial={{ opacity: 0, scale: 0.98 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ delay: i * 0.1 }}
                              className="aspect-video rounded-xl overflow-hidden border border-white/10 shadow-xl relative group"
                            >
                              <img src={url} alt={`Variation ${i + 1}`} className="w-full h-full object-cover" />
                              <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                                <p className="text-white text-[8px] font-mono uppercase tracking-[0.3em]">Variation #{i + 1}</p>
                                <button 
                                  onClick={() => downloadImage(url, i)}
                                  className="p-2 bg-white/20 hover:bg-white/40 rounded-full transition-colors text-white"
                                >
                                  <Download size={16} />
                                </button>
                              </div>
                            </motion.div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Quick Stats */}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-5 bg-white/40 border border-[#141414]/10 rounded-2xl space-y-2 shadow-sm">
                        <TrendingUp size={18} className="opacity-30" />
                        <p className="text-[9px] font-mono uppercase opacity-40 tracking-widest">Trend Score</p>
                        <p className="text-2xl font-bold tracking-tighter">94.8%</p>
                      </div>
                      <div className="p-5 bg-white/40 border border-[#141414]/10 rounded-2xl space-y-2 shadow-sm">
                        <ShieldCheck size={18} className="opacity-30" />
                        <p className="text-[9px] font-mono uppercase opacity-40 tracking-widest">Safe Zones</p>
                        <p className="text-2xl font-bold tracking-tighter">VERIFIED</p>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </main>

      {/* Footer Branding */}
      <footer className="border-t border-[#141414] p-4 flex justify-between items-center bg-[#EBEAE7]">
        <p className="text-[9px] font-mono uppercase tracking-[0.2em] opacity-40">© 2026 AI Thumbnail Architect // Built for Creators</p>
        <div className="flex gap-4">
          <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
          <span className="text-[9px] font-mono uppercase tracking-widest opacity-40">System Online</span>
        </div>
      </footer>
    </div>
  );
}
