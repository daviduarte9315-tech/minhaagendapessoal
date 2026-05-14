/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  serverTimestamp,
  Timestamp,
  orderBy
} from 'firebase/firestore';
import { onAuthStateChanged, User } from 'firebase/auth';
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  eachDayOfInterval, 
  isSameDay, 
  isToday, 
  addMonths, 
  subMonths,
  parseISO,
  isSameMonth
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { 
  Calendar as CalendarIcon, 
  Plus, 
  ChevronLeft, 
  ChevronRight, 
  LogOut, 
  Clock, 
  Tag, 
  Trash2, 
  X,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { auth, db, signInWithGoogle, logout } from './lib/firebase';
import { cn } from './lib/utils';
import { AgendaEvent, Category } from './types';

// Firestore Error Handler as required
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const CATEGORY_COLORS: Record<Category, string> = {
  work: 'bg-blue-500',
  personal: 'bg-emerald-500',
  health: 'bg-rose-500',
  leisure: 'bg-amber-500',
};

const CATEGORY_LABELS: Record<Category, string> = {
  work: 'Trabalho',
  personal: 'Pessoal',
  health: 'Saúde',
  leisure: 'Lazer',
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<AgendaEvent[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AgendaEvent | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startTime, setStartTime] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [category, setCategory] = useState<Category>('personal');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) {
      setEvents([]);
      return;
    }

    const q = query(
      collection(db, 'events'),
      where('ownerId', '==', user.uid),
      orderBy('startTime', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedEvents = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          startTime: (data.startTime as Timestamp).toDate(),
          endTime: data.endTime ? (data.endTime as Timestamp).toDate() : undefined,
          createdAt: (data.createdAt as Timestamp).toDate(),
          updatedAt: (data.updatedAt as Timestamp).toDate(),
        } as AgendaEvent;
      });
      setEvents(fetchedEvents);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'events');
    });

    return unsubscribe;
  }, [user]);

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const calendarDays = eachDayOfInterval({
    start: startDate,
    end: endDate,
  });

  const selectedDateEvents = useMemo(() => {
    return events.filter(event => isSameDay(event.startTime, selectedDate));
  }, [events, selectedDate]);

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;

    const eventData = {
      title,
      description,
      startTime: Timestamp.fromDate(new Date(startTime)),
      category,
      ownerId: user.uid,
      allDay: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      if (editingEvent) {
        await updateDoc(doc(db, 'events', editingEvent.id), {
          ...eventData,
          updatedAt: serverTimestamp(),
        });
      } else {
        await addDoc(collection(db, 'events'), eventData);
      }
      closeModal();
    } catch (error) {
      handleFirestoreError(error, editingEvent ? OperationType.UPDATE : OperationType.CREATE, 'events');
    }
  };

  const handleDeleteEvent = async (id: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este compromisso?')) return;
    try {
      await deleteDoc(doc(db, 'events', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'events');
    }
  };

  const openModal = (event?: AgendaEvent) => {
    if (event) {
      setEditingEvent(event);
      setTitle(event.title);
      setDescription(event.description || '');
      setStartTime(format(event.startTime, "yyyy-MM-dd'T'HH:mm"));
      setCategory(event.category);
    } else {
      setEditingEvent(null);
      setTitle('');
      setDescription('');
      // Set default time to selected date at current time
      const now = new Date();
      const defaultDateTime = new Date(selectedDate);
      defaultDateTime.setHours(now.getHours(), now.getMinutes());
      setStartTime(format(defaultDateTime, "yyyy-MM-dd'T'HH:mm"));
      setCategory('personal');
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingEvent(null);
    setTitle('');
    setDescription('');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-zinc-900"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7F4F0] p-6 selection:bg-black selection:text-white">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full text-center space-y-12"
        >
          <div className="space-y-4">
            <h1 className="text-8xl font-black tracking-tighter text-[#121212] leading-none" style={{ fontFamily: 'Georgia, serif' }}>Agenda.</h1>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-zinc-400">Minimalista. Funcional. Robusta.</p>
          </div>
          
          <button
            onClick={signInWithGoogle}
            className="w-full flex items-center justify-center gap-4 bg-[#121212] text-[#F7F4F0] py-6 px-4 rounded-sm font-bold tracking-[0.2em] uppercase hover:bg-black transition-all shadow-2xl active:scale-95"
          >
            <img src="https://www.google.com/favicon.ico" alt="Google" className="w-5 h-5 grayscale invert brightness-0" referrerPolicy="no-referrer" />
            Acessar com Google
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="h-screen flex bg-[#F7F4F0] text-[#121212] font-sans overflow-hidden">
      {/* Left Vertical Month Label */}
      <div className="w-20 lg:w-24 border-r border-black/10 flex flex-col items-center justify-between pb-8 bg-white/50 backdrop-blur-sm">
        <div className="pt-8">
           <CalendarIcon className="w-6 h-6 opacity-20" />
        </div>
        <span className="-rotate-180 text-[10px] lg:text-xs font-bold tracking-[0.4em] uppercase opacity-30 whitespace-nowrap" style={{ writingMode: 'vertical-rl' }}>
          {format(currentDate, 'MMMM — yyyy', { locale: ptBR })}
        </span>
        <button 
          onClick={logout}
          className="p-3 text-zinc-400 hover:text-rose-600 transition-colors"
          title="Sair"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header / Date Header */}
        <header className="p-8 lg:p-12 border-b border-black/10 flex flex-col md:flex-row justify-between items-start md:items-end gap-6 bg-[#F7F4F0]/80 backdrop-blur-sm sticky top-0 z-10">
          <div className="flex items-end gap-6">
            <h1 className="text-[100px] lg:text-[140px] leading-[0.8] font-black tracking-tighter" style={{ fontFamily: 'Georgia, serif' }}>
              {format(selectedDate, 'dd')}
            </h1>
            <div className="pb-2">
              <p className="text-xl lg:text-2xl font-bold uppercase tracking-widest leading-none">
                {format(selectedDate, 'EEEE', { locale: ptBR })}
              </p>
              <p className="text-xs font-bold uppercase tracking-[0.2em] opacity-40 mt-2">
                {format(selectedDate, 'MMMM', { locale: ptBR })}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-end gap-4 w-full md:w-auto">
            <div className="flex gap-2 p-1 bg-white/50 border border-black/5 rounded-lg">
              <button 
                onClick={() => setCurrentDate(subMonths(currentDate, 1))}
                className="p-2 hover:bg-black hover:text-white rounded-md transition-all"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button 
                onClick={() => {
                  const today = new Date();
                  setCurrentDate(today);
                  setSelectedDate(today);
                }}
                className="px-4 text-[10px] font-black uppercase tracking-[0.2em] border-x border-black/5 hover:bg-black hover:text-white transition-all flex items-center"
              >
                Hoje
              </button>
              <button 
                onClick={() => setCurrentDate(addMonths(currentDate, 1))}
                className="p-2 hover:bg-black hover:text-white rounded-md transition-all"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </header>

        {/* Agenda List and Mini Calendar */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          {/* Agenda List */}
          <div className="flex-1 overflow-y-auto p-8 lg:p-12">
            <div className="max-w-2xl">
              <div className="flex items-center gap-4 mb-10">
                <div className="h-[2px] bg-black flex-1 opacity-10" />
                <span className="text-[10px] font-black uppercase tracking-[0.4em] opacity-40">Agenda do Dia</span>
                <div className="h-[2px] bg-black flex-1 opacity-10" />
              </div>

              <div className="space-y-0 relative">
                {selectedDateEvents.length === 0 ? (
                  <div className="py-20 text-center opacity-30 select-none">
                    <p className="text-xs font-bold uppercase tracking-[0.3em]">Sem compromissos agendados</p>
                  </div>
                ) : (
                  selectedDateEvents.map((event) => (
                    <div 
                      key={event.id}
                      className="group border-b border-black/10 py-8 flex items-start gap-8 hover:bg-white/40 transition-all rounded-sm px-4 -mx-4"
                    >
                      <span className="w-20 font-mono text-sm font-bold opacity-30 group-hover:opacity-100 transition-opacity">
                        {format(event.startTime, 'HH:mm')}
                      </span>
                      <div className="flex-1 group-hover:translate-x-1 transition-transform">
                        <div className="flex items-center justify-between gap-4 mb-1">
                          <h3 className={cn(
                            "text-xl lg:text-3xl font-black tracking-tight leading-tight",
                            event.category === 'health' && "text-rose-600 italic",
                            event.category === 'work' && "underline decoration-2 decoration-black/10"
                          )}>
                            {event.title}
                          </h3>
                        </div>
                        {event.description && <p className="text-sm opacity-50 mt-2 font-medium max-w-lg">{event.description}</p>}
                        <div className="flex items-center gap-4 mt-4 opacity-0 group-hover:opacity-100 transition-all">
                          <button 
                            onClick={() => openModal(event)}
                            className="text-[10px] font-black uppercase tracking-widest hover:underline"
                          >
                            Editar
                          </button>
                          <button 
                            onClick={() => handleDeleteEvent(event.id)}
                            className="text-[10px] font-black uppercase tracking-widest text-rose-600 hover:underline"
                          >
                            Excluir
                          </button>
                        </div>
                      </div>
                      <div className={cn("w-3 h-3 rounded-full mt-3", CATEGORY_COLORS[event.category])} />
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Mini Calendar / Utility Bar (Visible on lg) */}
          <div className="hidden xl:flex flex-col w-[300px] border-l border-black/10 p-8 overflow-y-auto">
            <h2 className="text-[10px] font-black tracking-[0.3em] uppercase opacity-40 mb-8 text-center underline decoration-black/20 decoration-4 underline-offset-4">Mini Calendário</h2>
            <div className="grid grid-cols-7 gap-1 text-center">
              {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(d => (
                <div key={d} className="text-[9px] font-black opacity-30 mb-2">{d}</div>
              ))}
              {calendarDays.map((day) => {
                const isSelected = isSameDay(day, selectedDate);
                const isCurrentMonth = isSameMonth(day, monthStart);
                const hasEvents = events.some(e => isSameDay(e.startTime, day));

                return (
                  <button
                    key={day.toISOString()}
                    onClick={() => setSelectedDate(day)}
                    className={cn(
                      "aspect-square flex items-center justify-center text-[10px] font-bold rounded-sm transition-all",
                      !isCurrentMonth && "opacity-20",
                      isSelected ? "bg-black text-white" : "hover:bg-black/5",
                      hasEvents && !isSelected && "underline decoration-2 underline-offset-2"
                    )}
                  >
                    {format(day, 'd')}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Right Dark Sidebar (Simplified Design) */}
      <div className="hidden lg:flex w-[320px] bg-[#121212] text-[#F7F4F0] p-12 flex-col justify-between relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-full h-full pointer-events-none">
          <div className="absolute top-[-10%] right-[-10%] w-[120%] h-[120%] bg-white/5 blur-3xl opacity-20 rotate-12" />
        </div>

        <div className="relative z-10">
          <h2 className="text-[10px] font-black tracking-[0.4em] uppercase opacity-40 mb-12">Resumo Geral</h2>
          <div className="space-y-16">
            <div>
              <div className="flex justify-between items-baseline mb-4">
                <span className="text-6xl font-black italic select-none" style={{ fontFamily: 'Georgia, serif' }}>
                  {events.length.toString().padStart(2, '0')}
                </span>
                <span className="text-[10px] font-black tracking-widest opacity-40 uppercase">Eventos Totais</span>
              </div>
              <div className="h-[2px] bg-white opacity-10 w-full" />
              <p className="text-xs opacity-50 font-medium mt-4 tracking-tight leading-relaxed">
                Você tem {events.filter(e => isToday(e.startTime)).length} compromissos agendados para as próximas 24 horas.
              </p>
            </div>

            <div className="bg-white/5 border border-white/10 p-8 rounded-sm">
              <div className="flex items-center gap-2 mb-4 opacity-40">
                <Clock className="w-3 h-3" />
                <span className="text-[10px] font-black tracking-[0.2em] uppercase">Estatísticas</span>
              </div>
              <div className="space-y-3">
                 {Object.keys(CATEGORY_LABELS).map((cat) => {
                   const count = events.filter(e => e.category === cat).length;
                   const percentage = events.length > 0 ? (count / events.length) * 100 : 0;
                   return (
                     <div key={cat} className="space-y-1">
                       <div className="flex justify-between text-[10px] font-medium opacity-60">
                         <span>{CATEGORY_LABELS[cat as Category]}</span>
                         <span>{count}</span>
                       </div>
                       <div className="h-1 bg-white/5 w-full rounded-full overflow-hidden">
                         <div className={cn("h-full transition-all", CATEGORY_COLORS[cat as Category])} style={{ width: `${percentage}%` }} />
                       </div>
                     </div>
                   );
                 })}
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10">
          <button 
            onClick={() => openModal()}
            className="w-full border border-white/30 py-8 text-[11px] font-black tracking-[0.4em] uppercase hover:bg-[#F7F4F0] hover:text-[#121212] transition-all active:scale-95 flex items-center justify-center gap-3 group"
          >
            Nova Entrada
            <Plus className="w-4 h-4 group-hover:rotate-90 transition-transform" />
          </button>
        </div>
      </div>

      {/* Mobile Fab */}
      <button 
        onClick={() => openModal()}
        className="lg:hidden fixed bottom-8 right-8 w-16 h-16 bg-black text-white rounded-full shadow-2xl flex items-center justify-center z-40 active:scale-95"
      >
        <Plus className="w-8 h-8" />
      </button>

      {/* Modal Form */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeModal}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#F7F4F0] w-full max-w-xl shadow-[0_0_100px_rgba(0,0,0,0.2)] relative z-10 border border-black/10"
            >
              <div className="p-10 border-b border-black/10 flex items-center justify-between">
                <h2 className="text-4xl font-black tracking-tighter italic" style={{ fontFamily: 'Georgia, serif' }}>
                  {editingEvent ? 'Editar' : 'Novo'}
                </h2>
                <button onClick={closeModal} className="p-3 hover:bg-black hover:text-white rounded-full transition-colors"><X className="w-6 h-6" /></button>
              </div>
              
              <form onSubmit={handleAddEvent} className="p-10 space-y-8">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-black/30 uppercase tracking-[0.4em] pl-1">Identificação do Evento</label>
                  <input 
                    type="text" 
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="TÍTULO DO COMPROMISSO"
                    className="w-full bg-transparent border-b-2 border-black/10 rounded-none px-1 py-4 text-2xl font-black focus:outline-none focus:border-black transition-all placeholder:text-black/10 uppercase"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-black/30 uppercase tracking-[0.4em] pl-1">Cronograma</label>
                    <input 
                      type="datetime-local" 
                      required
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full bg-black/5 border border-black/10 rounded-sm px-4 py-4 focus:outline-none focus:bg-black focus:text-white transition-all font-mono text-sm uppercase font-bold"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-black/30 uppercase tracking-[0.4em] pl-1">Classificação</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as Category)}
                      className="w-full bg-black/5 border border-black/10 rounded-sm px-4 py-4 focus:outline-none focus:bg-black focus:text-white transition-all appearance-none font-bold uppercase text-xs tracking-widest"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>{label.toUpperCase()}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-black/30 uppercase tracking-[0.4em] pl-1">Anotações Adicionais</label>
                  <textarea 
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="DETALHES OU OBSERVAÇÕES..."
                    rows={4}
                    className="w-full bg-black/5 border border-black/10 rounded-sm px-6 py-6 focus:outline-none focus:bg-black focus:text-white transition-all resize-none font-medium text-sm placeholder:text-black/20"
                  />
                </div>

                <button 
                  type="submit"
                  className="w-full bg-[#121212] text-[#F7F4F0] py-8 font-black tracking-[0.5em] uppercase hover:bg-black transition-all shadow-2xl active:scale-95"
                >
                  {editingEvent ? 'Atualizar Entrada' : 'Confirmar Registro'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
