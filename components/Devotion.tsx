
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Heart, Sparkles, Loader2, Save, Calendar, Filter, ChevronRight, BookOpen, Sun, Moon, Leaf, Snowflake, Lightbulb, ArrowLeft, Share2, Library, Pencil, RefreshCw } from 'lucide-react';
import { generateDevotional, type DevotionalParams, type DevotionalResponse } from '../services/geminiService';
import { supabase } from '../supabaseClient';
import DevotionShareCards from './DevotionShareCards';
import DevotionEditor from './DevotionEditor';
import DevotionLibrary from './DevotionLibrary';
import DevotionStylePicker from './DevotionStylePicker';
import { useDevotionLibrary } from '../hooks/useDevotionLibrary';
import { useWeekPreparation } from '../hooks/useWeekPreparation';
import { fromSaved, type SavedDevotion } from '../services/devotionLibrary';
import { devotionLabels, languageNames, loadDevotionStyle, saveDevotionStyle, type DevotionStyle } from '../utils/devotionStyles';
import { getGeneralPreparedDevotion, getPreparedDevotion } from '../utils/preparedDevotions';
import { useLocalDay } from '../hooks/useLocalDay';
import { DailyVersePlan, type DailyPlan } from '../utils/dailyVersePlan';
import { getScriptureText, getVerseByReference } from '../services/dailyVerseService';
import { DailyVerse } from '../types';
import { useLocation } from 'react-router-dom';

// --- Configuration Data ---
const DEVOTION_CONFIG = {
  seasons: [
    { id: "EPIPHANY", name: "Epiphany", icon: Sun, color: "text-yellow-600", bg: "bg-yellow-50" },
    { id: "LENT", name: "Lent", icon: Moon, color: "text-purple-600", bg: "bg-purple-50" },
    { id: "HOLY_WEEK", name: "Holy Week", icon: BookOpen, color: "text-red-800", bg: "bg-red-50" },
    { id: "EASTER", name: "Easter Season", icon: Sun, color: "text-yellow-500", bg: "bg-yellow-100" },
    { id: "PENTECOST", name: "Pentecost", icon: Sparkles, color: "text-red-500", bg: "bg-orange-50" },
    { id: "ORDINARY_TIME", name: "Ordinary Time", icon: Leaf, color: "text-green-600", bg: "bg-green-50" },
    { id: "ADVENT", name: "Advent", icon: Snowflake, color: "text-blue-600", bg: "bg-blue-50" },
    { id: "CHRISTMAS", name: "Christmas Season", icon: StarIcon, color: "text-yellow-400", bg: "bg-slate-800" }
  ]
};

// Helper component for icon fallback
function StarIcon(props: any) {
  return <Sparkles {...props} />;
}

const Devotion: React.FC = () => {
  const location = useLocation();
  const todayStr = useLocalDay();
  const pdfContentRef = useRef<HTMLDivElement>(null);
  
  const [mode, setMode] = useState<'today' | 'date' | 'season' | 'library'>('today');
  const [view, setView] = useState<'flash' | 'full'>('flash');
  
  // State
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | null>(null);
  
  // Generation State
  const [generatedContent, setGeneratedContent] = useState<DevotionalResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);

  // Daily Verse Data (fetched from Supabase)
  const [dailyVerse, setDailyVerse] = useState<DailyVerse | null>(null);
  const [verseLoading, setVerseLoading] = useState(false);

  const [generationNotice, setGenerationNotice] = useState('');
  const [retryParams, setRetryParams] = useState<DevotionalParams | null>(null);
  const [retryFresh, setRetryFresh] = useState(false);
  const generationId = useRef(0);
  const handledEntry = useRef('');

  const [style, setStyle] = useState(loadDevotionStyle);
  const library = useDevotionLibrary();
  const week = useWeekPreparation(library);
  // The library entry on screen; a prepared devotion has none until it is edited.
  const [record, setRecord] = useState<SavedDevotion | null>(null);
  const [editing, setEditing] = useState(false);
  const [passage, setPassage] = useState<Awaited<ReturnType<typeof getScriptureText>>>(null);
  const openReference = generatedContent?.scripture;
  useEffect(() => {
    let active = true;
    setPassage(null);
    if (openReference) {
      getScriptureText(openReference).then(found => { if (active) setPassage(found); })
        .catch(error => console.warn('Could not load the scripture:', error));
    }
    return () => { active = false; };
  }, [openReference]);

  const activePlan = useMemo(
    () => DailyVersePlan.planForDate(mode === 'date' ? selectedDate : todayStr),
    [mode, selectedDate, todayStr],
  );

  // Fetch verse content when active plan changes
  useEffect(() => {
      let current = true;
      if (activePlan && activePlan.scripture) {
          const loadVerse = async () => {
              setVerseLoading(true);
              const data = await getVerseByReference(activePlan.scripture);
              if (!current) return;
              setDailyVerse(data);
              setVerseLoading(false);
          };
          loadVerse();
      } else {
          setDailyVerse(null);
          setVerseLoading(false);
      }
      return () => { current = false; };
  }, [activePlan]);

  const seasonEntries = useMemo(
    () => selectedSeasonId ? DailyVersePlan.seasonDays(selectedSeasonId, todayStr) : [],
    [selectedSeasonId, todayStr],
  );

  const getSeasonInfo = (id: string) => DEVOTION_CONFIG.seasons.find(s => s.id === id);

  const openSaved = (row: SavedDevotion) => {
    ++generationId.current;
    setLoading(false);
    setGenerationNotice('');
    setRetryParams(null);
    setEditing(false);
    setRecord(row);
    setGeneratedContent(fromSaved(row));
    setView('full');
  };

  const changeStyle = (next: DevotionStyle) => {
    setStyle(next);
    saveDevotionStyle(next);
  };

  // Opens the saved devotion for this day and style, or writes one. "fresh" always writes a new one.
  const handleGenerate = async (params: DevotionalParams, fresh = false) => {
    const request = ++generationId.current;
    setGenerationNotice('');
    setRetryParams(null);
    setLoading(true);

    const finalParams = { ...params, style: params.style || style };
    try {
      if (!fresh && finalParams.date && finalParams.scripture) {
        await library.ready();
        if (request !== generationId.current) return;
        const saved = library.find(finalParams.date, finalParams.scripture, finalParams.style);
        if (saved) return openSaved(saved);
      }

      const result = await generateDevotional(finalParams);
      if ('devotion' in result) {
        let saved: SavedDevotion | null = null;
        let notice = '';
        try {
          saved = await library.save(result.devotion);
        } catch (error) {
          console.error('Could not save the devotion:', error);
          notice = 'This devotion could not be saved to your library.';
        }
        // It is still saved if the person has moved on to something else.
        if (request !== generationId.current) return;
        setRecord(saved);
        setGenerationNotice(notice);
        setGeneratedContent(result.devotion);
        setView('full');
      } else if (request === generationId.current) {
        if (fresh) {
          setGenerationNotice(`${result.error} Your saved devotion has not changed.`);
        } else {
          const day = finalParams.date || todayStr;
          const prepared = getPreparedDevotion(finalParams.scripture) || getGeneralPreparedDevotion(day);
          setRecord(null);
          setGeneratedContent({
            date: day, seasonId: finalParams.seasonId, calendarTag: finalParams.calendarTag, ...prepared,
          });
          setView('full');
          const differs = prepared.scripture !== finalParams.scripture;
          setGenerationNotice(`${result.error} Here is a prepared English devotion${differs ? ` on ${prepared.scripture}` : ''} meanwhile.`);
        }
        setRetryParams(finalParams);
        setRetryFresh(fresh);
      }
    } finally {
      if (request === generationId.current) setLoading(false);
    }
  };

  const writeAnother = () => {
    if (!record) return;
    void handleGenerate({
      date: record.devotion_date, scripture: record.scripture, seasonId: record.season_id || undefined,
      calendarTag: record.calendar_tag || undefined,
      style: { length: record.length, audience: record.audience, language: record.language },
    }, true);
  };

  const saveEdit = async (edited: DevotionalResponse) => {
    const saved = await library.save(edited, record || undefined);
    setRecord(saved);
    setGeneratedContent(fromSaved(saved));
    setEditing(false);
  };

  const markReviewed = async () => {
    if (!generatedContent || !record) return;
    try {
      setRecord(await library.save(generatedContent, record, true));
    } catch {
      setGenerationNotice('That could not be saved. Please try again.');
    }
  };

  useEffect(() => {
    if (location.state?.autoGenerate && handledEntry.current !== location.key) {
      handledEntry.current = location.key;
      if (activePlan) void handleGenerate(activePlan);
    }
  }, [location.key, location.state, activePlan]);

  const saveToIdeas = async () => {
    if (!generatedContent) return;
    setSaving(true);
    
    const noteContent = `SCRIPTURE DEVOTION
Date: ${generatedContent.date}
Title: ${generatedContent.title}

Scripture:
${generatedContent.scripture}${passage ? `\n${passage.text} (${passage.translation})` : ''}

Reflection:
${generatedContent.content}

Question: ${generatedContent.reflectionQuestion}

Prayer:
${generatedContent.prayer}`;

    const { error } = await supabase.from('ideas').insert([{
        idea_date: todayStr,
        place: 'Devotional Generator',
        note: noteContent
    }]);

    setSaving(false);
    if (!error) alert('Saved to your Ideas Journal!');
    else alert('Failed to save.');
  };

  const handleShare = async () => {
    if (!generatedContent) return;
    setSharing(true);

    try {
      const { createDevotionPdf } = await import('../utils/devotionPdf');
      const dateStrFinal = new Date(generatedContent.date + 'T12:00:00').toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      });
      const finalDoc = await createDevotionPdf(generatedContent, dateStrFinal, await getScriptureText(generatedContent.scripture));

      // Generate PDF as blob for sharing
      const pdfBlob = finalDoc.output('blob');
      const fileName = `devotion-${generatedContent.date}.pdf`;
      
      // Try to share via Web Share API if available (for mobile)
      if (navigator.share && navigator.canShare) {
        const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
        
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              title: generatedContent.title,
              text: `Daily Devotion - ${dateStrFinal}`,
              files: [file]
            });
            setSharing(false);
            return;
          } catch (shareErr) {
            // If user cancels or share fails, fall back to download
            if ((shareErr as Error).name !== 'AbortError') {
              console.log('Share failed, downloading instead:', shareErr);
            }
          }
        }
      }
      
      // Fallback: Download the PDF
      finalDoc.save(fileName);
      
      // Show success message
      setTimeout(() => {
        alert('PDF downloaded successfully! Check your downloads folder.');
      }, 500);

    } catch (err) {
      console.error('Error generating PDF:', err);
      alert('Error generating PDF. Details: ' + (err as Error).message);
      
      // Fallback: Share as text
      const shareText = `${generatedContent.title}

${generatedContent.scripture}${passage ? `\n${passage.text} (${passage.translation})` : ''}

${generatedContent.content}

${labels.reflection}: ${generatedContent.reflectionQuestion}

${labels.prayer}: ${generatedContent.prayer}

- Rev C K. Coffie`;

      try {
        if (navigator.share) {
          await navigator.share({
            title: generatedContent.title,
            text: shareText,
          });
        } else {
          await navigator.clipboard.writeText(shareText);
          alert('Devotion copied to clipboard!');
        }
      } catch (clipErr) {
        console.error('Fallback share error:', clipErr);
      }
    } finally {
      setSharing(false);
    }
  };

  const labels = devotionLabels[generatedContent?.style?.language || 'en'];

  const handleReset = () => {
      ++generationId.current;
      setGenerationNotice('');
      setRetryParams(null);
      setLoading(false);
      setEditing(false);
      setView('flash');
  };

  const previousDay = useRef(todayStr);
  useEffect(() => {
    if (previousDay.current !== todayStr && mode === 'today') handleReset();
    previousDay.current = todayStr;
  }, [todayStr, mode]);

  // --- Render Components ---

  const renderFlashCard = (plan: DailyPlan) => {
      const season = getSeasonInfo(plan.seasonId);
      const SeasonIcon = season?.icon || Leaf;

      // Check if we have an image from Supabase
      const bgImage = dailyVerse?.image_url;
      const hasBgImage = !!bgImage;

      // Default background logic if no image
      const bgStyle = season?.id === 'CHRISTMAS' || season?.id === 'ADVENT' 
        ? "bg-gradient-to-br from-slate-800 to-slate-900 text-white" 
        : "bg-white text-gray-900";

      return (
        <div className={`relative rounded-2xl shadow-xl overflow-hidden transform transition-all duration-500 hover:shadow-2xl ${hasBgImage ? 'text-white' : bgStyle} min-h-[400px] flex flex-col`}>
             {/* Background Image Layer */}
             {hasBgImage ? (
                 <>
                    <div className="absolute inset-0 bg-cover bg-center transition-transform duration-1000 hover:scale-105" style={{ backgroundImage: `url(${bgImage})` }}></div>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/30"></div>
                 </>
             ) : (
                 <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1507692049790-de58293a469d?q=80&w=2670&auto=format&fit=crop')] bg-cover bg-center opacity-10 mix-blend-overlay"></div>
             )}
             
             {/* Content Container */}
             <div className="relative z-10 flex-1 flex flex-col p-8 md:p-10">
                
                {/* Header: Date & Season */}
                <div className="flex justify-between items-start mb-8">
                    <div className="flex flex-col">
                         <span className="text-xs font-bold uppercase tracking-widest opacity-70 mb-1">Date</span>
                         <span className="text-xl font-bold font-serif">{new Date(plan.date + 'T00:00:00').toLocaleDateString()}</span>
                    </div>
                    {plan.calendarTag && (
                        <div className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider backdrop-blur-sm bg-black/20 text-white border border-white/20`}>
                           {plan.calendarTag}
                        </div>
                    )}
                </div>

                {/* Main: Title & Scripture */}
                <div className="flex-1 flex flex-col justify-center space-y-6 text-center">
                    <div>
                         <span className="text-xs font-bold uppercase tracking-widest opacity-70 mb-2 block">{plan.theme}</span>
                         <h2 className="text-3xl md:text-5xl font-serif font-bold leading-tight">{plan.scripture}</h2>
                    </div>
                    
                    <div className="w-16 h-1 bg-current mx-auto opacity-30 rounded-full"></div>

                    <div>
                         {verseLoading ? (
                             <div className="flex justify-center"><Loader2 className="w-6 h-6 animate-spin opacity-50"/></div>
                         ) : dailyVerse?.text ? (
                             <p className="text-lg md:text-xl font-medium opacity-90 leading-relaxed max-w-2xl mx-auto">
                                "{dailyVerse.text}"
                             </p>
                         ) : (
                             <p className="text-sm opacity-60 italic">
                                Verse text unavailable. Click below to read devotion.
                             </p>
                         )}
                    </div>
                </div>

                {/* Footer: Action */}
                <div className="mt-8 pt-6 border-t border-current/10 text-center">
                    <button 
                        onClick={() => handleGenerate(plan)}
                        disabled={loading}
                        className={`inline-flex items-center gap-2 px-8 py-4 rounded-xl font-bold text-lg transition-transform active:scale-95 shadow-lg ${hasBgImage ? 'bg-white/20 backdrop-blur-md hover:bg-white/30 text-white border border-white/30' : 'bg-primary text-white hover:bg-blue-600'}`}
                    >
                        {loading ? <Loader2 className="animate-spin w-5 h-5"/> : <BookOpen className="w-5 h-5" />}
                        {library.find(plan.date, plan.scripture, style) ? 'Open Saved Devotion' : 'Read Full Devotion'}
                    </button>
                    {/* Season Tag Bottom */}
                    <div className="mt-4 flex items-center justify-center gap-2 opacity-60 text-sm">
                        <SeasonIcon className="w-4 h-4" />
                        <span>{season?.name}</span>
                    </div>
                </div>
             </div>
        </div>
      );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in pb-16">
        {/* Top Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-4 border-b border-gray-200 pb-6">
            <div className="flex items-center gap-4">
                {view === 'full' && (
                    <button onClick={handleReset} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                        <ArrowLeft className="w-6 h-6 text-gray-600"/>
                    </button>
                )}
                <div>
                    <h1 className="text-4xl font-bold text-gray-800 flex items-center gap-3">
                        <Heart className="w-10 h-10 text-red-500 fill-red-50" />
                        Scripture Devotion
                    </h1>
                </div>
            </div>
            
            {/* Navigation Tabs - Hidden if viewing full content to focus reading */}
            {view === 'flash' && (
                <div className="flex flex-wrap bg-gray-100 p-1 rounded-lg self-start md:self-auto">
                    {[
                        { id: 'today', label: 'Today', icon: Sun },
                        { id: 'date', label: 'Pick Date', icon: Calendar },
                        { id: 'season', label: 'Season', icon: Filter },
                        { id: 'library', label: 'Library', icon: Library }
                    ].map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => { handleReset(); setMode(tab.id as any); setGeneratedContent(null); }}
                            className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${mode === tab.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                        >
                            <tab.icon className="w-4 h-4" />
                            {tab.label}
                        </button>
                    ))}
                </div>
            )}
        </div>

        {loading && <p role="status">Generating your devotion… This can take a minute or so when the AI service is busy.</p>}
        {generationNotice && (
          <div role="status" className="flex items-center justify-between gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            <span>{generationNotice}</span>
            {retryParams && <button className="font-semibold underline" disabled={loading}
              onClick={() => handleGenerate(retryParams, retryFresh)}>Try again</button>}
          </div>
        )}
        {/* --- VIEW: FLASH SCREEN (DEFAULT) --- */}
        {view === 'flash' && (
            <div className="animate-fade-in space-y-6">
                <DevotionStylePicker style={style} onChange={changeStyle} disabled={loading || !!week.writing} />
                {mode === 'library' && (
                    <DevotionLibrary library={library} week={week} style={style} today={todayStr} onOpen={openSaved} />
                )}
                {mode === 'today' && (
                    activePlan && renderFlashCard(activePlan)
                )}

                {mode === 'date' && (
                    <div className="space-y-6">
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4">
                            <Calendar className="w-6 h-6 text-gray-400" />
                            <input 
                                type="date" 
                                value={selectedDate}
                                onChange={(e) => { handleReset(); setSelectedDate(e.target.value); setGeneratedContent(null); }}
                                className="flex-1 text-lg border-none focus:ring-0 text-gray-700 font-medium"
                            />
                        </div>
                        {activePlan ? renderFlashCard(activePlan) : (
                             <div className="text-center py-12 bg-gray-50 rounded-xl border border-dashed border-gray-300">
                                <p className="text-gray-500">Choose a date to see its reading.</p>
                            </div>
                        )}
                    </div>
                )}

                {mode === 'season' && (
                    <div>
                        {!selectedSeasonId ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                {DEVOTION_CONFIG.seasons.map(season => (
                                    <button
                                        key={season.id}
                                        onClick={() => setSelectedSeasonId(season.id)}
                                        className={`p-6 rounded-xl border text-left transition-all hover:shadow-md ${season.bg} border-transparent hover:border-gray-200`}
                                    >
                                        <season.icon className={`w-8 h-8 ${season.color} mb-3`} />
                                        <h3 className={`font-bold text-lg ${season.color}`}>{season.name}</h3>
                                        <p className="text-sm text-gray-500 mt-1">
                                            See the daily readings
                                        </p>
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div>
                                <button 
                                    onClick={() => setSelectedSeasonId(null)}
                                    className="mb-6 flex items-center text-sm text-gray-500 hover:text-gray-800"
                                >
                                    &larr; Back to Seasons
                                </button>
                                <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
                                     {(() => {
                                         const s = getSeasonInfo(selectedSeasonId);
                                         const Icon = s?.icon || Filter;
                                         return <><Icon className={`w-6 h-6 ${s?.color}`}/> {s?.name}</>;
                                     })()}
                                </h2>
                                <div className="grid gap-4">
                                    {seasonEntries.length > 0 ? seasonEntries.map(plan => (
                                        <div key={plan.date} className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex justify-between items-center group hover:border-blue-200 transition-colors">
                                            <div>
                                                <div className="text-xs font-bold text-gray-500 uppercase mb-1">{new Date(plan.date + 'T00:00:00').toLocaleDateString()}{plan.importance !== 'normal' && ` · ${plan.calendarTag}`}</div>
                                                <h3 className="text-lg font-bold text-gray-800">{plan.theme}</h3>
                                                <p className="text-gray-500 text-sm">{plan.scripture}</p>
                                            </div>
                                            <button 
                                                onClick={() => handleGenerate(plan)}
                                                disabled={loading}
                                                aria-label={`Read the devotion for ${plan.theme}`}
                                                className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center text-gray-400 group-hover:bg-blue-600 group-hover:text-white transition-all"
                                            >
                                                <ChevronRight className="w-5 h-5" />
                                            </button>
                                        </div>
                                    )) : (
                                        <div className="text-center py-10 text-gray-500 italic">No specific plans listed for this season yet.</div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        )}

        {/* --- VIEW: FULL CONTENT --- */}
        {view === 'full' && generatedContent && editing && (
            <DevotionEditor devotion={generatedContent} onSave={saveEdit} onCancel={() => setEditing(false)} />
        )}
        {view === 'full' && generatedContent && !editing && record && record.language !== 'en' && !record.reviewed && (
            <div role="note" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
                <span>This {languageNames[record.language]} was written by AI. Please check the wording before you share it.</span>
                <button type="button" onClick={markReviewed} className="font-semibold underline">I’ve checked it</button>
            </div>
        )}
        {view === 'full' && generatedContent && !editing && (
            <div ref={pdfContentRef} className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden animate-fade-in ring-1 ring-black/5">
                <div className="bg-gradient-to-b from-white to-gray-50 p-8 md:p-12">
                    
                    {/* Header: Date & Title */}
                    <div className="mb-8 text-center">
                         <span className="inline-block mb-3 text-xs font-bold tracking-widest text-gray-400 uppercase">
                            {record ? 'In your library' : 'Prepared devotion'} · {generatedContent.calendarTag || generatedContent.seasonId || generatedContent.date}
                         </span>
                         <h1 className="text-3xl md:text-4xl font-serif font-bold text-gray-900 mb-6 leading-tight">
                            {generatedContent.title}
                         </h1>
                         <div className="w-16 h-1 bg-red-500 mx-auto rounded-full"></div>
                    </div>

                    {/* Scripture Quote */}
                    <div className="bg-red-50/50 border-l-4 border-red-500 p-6 my-8 rounded-r-lg">
                        <p className="font-serif text-xl md:text-2xl text-red-900 italic leading-relaxed">
                            {passage ? passage.text : generatedContent.scripture}
                        </p>
                        {passage && <p className="mt-3 font-semibold text-red-900">{generatedContent.scripture} ({passage.translation})</p>}
                    </div>

                    {/* Main Content */}
                    <div className="prose prose-lg prose-headings:font-serif prose-headings:font-bold prose-p:text-gray-700 prose-p:leading-relaxed max-w-none">
                        <div className="whitespace-pre-wrap">{generatedContent.content}</div>
                    </div>

                    {/* Reflection & Prayer Grid */}
                    <div className="grid md:grid-cols-2 gap-6 mt-12">
                        <div className="bg-blue-50 p-6 rounded-xl border border-blue-100 relative">
                            <div className="absolute -top-3 -left-3 bg-white p-2 rounded-full border border-blue-100 shadow-sm">
                                <Lightbulb className="w-5 h-5 text-blue-600" />
                            </div>
                            <h3 className="font-bold text-blue-900 mb-2 ml-2">{labels.reflection}</h3>
                            <p className="text-blue-800 italic leading-relaxed">
                                {generatedContent.reflectionQuestion}
                            </p>
                        </div>
                        
                        <div className="bg-gray-50 p-6 rounded-xl border border-gray-200 relative">
                             <div className="absolute -top-3 -left-3 bg-white p-2 rounded-full border border-gray-200 shadow-sm">
                                <Heart className="w-5 h-5 text-red-500" />
                            </div>
                            <h3 className="font-bold text-gray-900 mb-2 ml-2">{labels.prayer}</h3>
                            <p className="text-gray-700 font-serif leading-relaxed">
                                {generatedContent.prayer}
                            </p>
                        </div>
                    </div>
                </div>
                
                {/* Footer Actions */}
                <div className="bg-gray-50 px-8 py-4 flex flex-col sm:flex-row justify-between items-center border-t border-gray-100 gap-4">
                    <span className="text-sm text-gray-400 italic">Rev C K. Coffie</span>
                    <div className="flex flex-wrap justify-center gap-2 w-full sm:w-auto">
                        <DevotionShareCards devotion={generatedContent} />
                        <button 
                            onClick={handleReset}
                            className="flex-1 sm:flex-none px-6 py-3 border border-gray-300 bg-white rounded-lg text-gray-700 hover:bg-gray-50 font-medium"
                        >
                            Close
                        </button>
                        <button
                            onClick={() => setEditing(true)}
                            disabled={loading}
                            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-3 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium shadow-sm"
                        >
                            <Pencil className="w-4 h-4"/> Edit
                        </button>
                        {record && (
                            <button
                                onClick={writeAnother}
                                disabled={loading}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-3 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium shadow-sm disabled:opacity-60"
                            >
                                {loading ? <Loader2 className="w-4 h-4 animate-spin"/> : <RefreshCw className="w-4 h-4"/>} Write another
                            </button>
                        )}
                        <button 
                            onClick={handleShare} 
                            disabled={sharing} 
                            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-3 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium shadow-sm transition-colors"
                        >
                            {sharing ? <Loader2 className="w-4 h-4 animate-spin"/> : <Share2 className="w-4 h-4"/>}
                            Share as PDF
                        </button>
                        <button 
                            onClick={saveToIdeas} 
                            disabled={saving} 
                            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 bg-gray-900 text-white rounded-lg hover:bg-black font-medium shadow-sm transition-colors"
                        >
                            {saving ? <Loader2 className="w-4 h-4 animate-spin"/> : <Save className="w-4 h-4"/>}
                            Save to Journal
                        </button>
                    </div>
                </div>
            </div>
        )}
    </div>
  );
};

export default Devotion;
