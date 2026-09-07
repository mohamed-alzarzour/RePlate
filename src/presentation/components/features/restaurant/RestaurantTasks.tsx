'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  CheckCircle2, 
  Circle, 
  Plus, 
  Trash2, 
  Calendar, 
  Flag,
  Loader2
} from 'lucide-react';
import { format } from 'date-fns';

interface Task {
  id: string;
  content: string;
  isCompleted: boolean;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  dueDate?: string;
}

export function RestaurantTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newTaskContent, setNewTaskContent] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [newTaskDate, setNewTaskDate] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  // Fetch Tasks
  useEffect(() => {
    const fetchTasks = async () => {
      try {
        const res = await fetch('/api/restaurant/tasks');
        if (res.ok) {
          const data = await res.json();
          // Sort locally if needed: Pending first, then Priority High->Low
          const sorted = data.tasks.sort((a: Task, b: Task) => {
            if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
            const pMap = { HIGH: 3, MEDIUM: 2, LOW: 1 };
            return pMap[b.priority] - pMap[a.priority];
          });
          setTasks(sorted);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchTasks();
  }, []);

  // Add Task
  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskContent.trim()) return;

    setIsAdding(true);
    try {
      const res = await fetch('/api/restaurant/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: newTaskContent,
          priority: newTaskPriority,
          dueDate: newTaskDate || undefined
        })
      });

      if (res.ok) {
        const { task } = await res.json();
        setTasks(prev => [task, ...prev].sort((a, b) => {
            if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
            const pMap: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };
            return (pMap[b.priority] || 0) - (pMap[a.priority] || 0);
        }));
        setNewTaskContent('');
        setNewTaskDate('');
        setNewTaskPriority('MEDIUM');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsAdding(false);
    }
  };

  // Toggle Complete
  const toggleComplete = async (id: string, currentStatus: boolean) => {
    // Optimistic update
    setTasks(prev => prev.map(t => t.id === id ? { ...t, isCompleted: !currentStatus } : t)
      .sort((a, b) => {
          if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
            const pMap: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };
            return (pMap[b.priority] || 0) - (pMap[a.priority] || 0);
      }));

    try {
      await fetch(`/api/restaurant/tasks/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isCompleted: !currentStatus })
      });
    } catch (err) {
      console.error(err);
      // Revert if failed (omitted for brevity)
    }
  };

  // Delete Task
  const deleteTask = async (id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id));
    try {
      await fetch(`/api/restaurant/tasks/${id}`, { method: 'DELETE' });
    } catch (err) {
      console.error(err);
    }
  };

  const getPriorityColor = (p: string) => {
    switch (p) {
      case 'HIGH': return 'text-red-600 bg-red-50 border-red-100';
      case 'MEDIUM': return 'text-orange-600 bg-orange-50 border-orange-100';
      case 'LOW': return 'text-green-600 bg-green-50 border-green-100';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
       <div className="flex items-center justify-between">
        <div>
            <h2 className="text-2xl font-bold text-gray-900">Task Board</h2>
            <p className="text-gray-500">Manage daily operations and team todos</p>
        </div>
        <div className="text-sm font-medium text-gray-500 bg-gray-100 px-3 py-1 rounded-full">
            {tasks.filter(t => !t.isCompleted).length} Pending
        </div>
      </div>

      {/* Add Task Form */}
      <form onSubmit={handleAdd} className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 flex flex-col md:flex-row gap-4 items-start md:items-center">
        <div className="flex-1 w-full">
          <input
            type="text"
            placeholder="Add a new task..."
            value={newTaskContent}
            onChange={(e) => setNewTaskContent(e.target.value)}
            className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none"
          />
        </div>
        
        <div className="flex gap-2 w-full md:w-auto">
          <select
            value={newTaskPriority}
            onChange={(e) => setNewTaskPriority(e.target.value as any)}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-orange-500 outline-none"
          >
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
          </select>
          
          <input
            type="date"
            value={newTaskDate}
            onChange={(e) => setNewTaskDate(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-orange-500 outline-none"
          />
          
          <button
            type="submit"
            disabled={isAdding || !newTaskContent}
            className="px-4 py-2 bg-gray-900 text-white rounded-xl font-medium hover:bg-gray-800 disabled:opacity-50 transition-colors flex items-center gap-2 whitespace-nowrap"
          >
            {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Add
          </button>
        </div>
      </form>

      {/* Task List */}
      <div className="space-y-2">
        {isLoading ? (
          <div className="text-center py-12">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-orange-500" />
          </div>
        ) : tasks.length === 0 ? (
          <div className="text-center py-12 text-gray-500 bg-white rounded-2xl border border-dashed border-gray-200">
            <CheckCircle2 className="w-12 h-12 mx-auto mb-2 opacity-20" />
            <p>All clear! No tasks needed.</p>
          </div>
        ) : (
          <AnimatePresence>
            {tasks.map(task => (
              <motion.div
                key={task.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className={`group flex items-center gap-4 p-4 rounded-xl border transition-all ${
                  task.isCompleted 
                    ? 'bg-gray-50 border-gray-100 opacity-60' 
                    : 'bg-white border-gray-200 hover:border-gray-300 shadow-sm'
                }`}
              >
                <button
                  onClick={() => toggleComplete(task.id, task.isCompleted)}
                  className={`flex-shrink-0 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${
                    task.isCompleted 
                      ? 'bg-green-500 border-green-500 text-white' 
                      : 'border-gray-300 hover:border-orange-500 text-transparent'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                </button>

                <div className="flex-1 min-w-0">
                  <p className={`font-medium truncate ${task.isCompleted ? 'line-through text-gray-500' : 'text-gray-900'}`}>
                    {task.content}
                  </p>
                  <div className="flex items-center gap-3 mt-1 text-xs">
                     <span className={`px-2 py-0.5 rounded-md border ${getPriorityColor(task.priority)} font-medium`}>
                       {task.priority}
                     </span>
                     {task.dueDate && (
                       <span className={`flex items-center gap-1 ${
                         new Date(task.dueDate) < new Date() && !task.isCompleted ? 'text-red-500 font-medium' : 'text-gray-500'
                       }`}>
                         <Calendar className="w-3 h-3" />
                         {format(new Date(task.dueDate), 'MMM d')}
                       </span>
                     )}
                  </div>
                </div>

                <button
                  onClick={() => deleteTask(task.id)}
                  className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
