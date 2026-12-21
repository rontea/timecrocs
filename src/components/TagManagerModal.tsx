import React, { useState } from 'react';
import { X, Tag, Volume2, Trash2, Pencil } from 'lucide-react';
import { CustomTag, SoundType } from '../types/index.js';
import { playSound } from '../utils/sound.js';

interface TagManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  tags: CustomTag[];
  onSaveTag: (tag: CustomTag) => void;
  onDeleteTag: (id: string) => Promise<boolean | void> | void;
}

export const TagManagerModal: React.FC<TagManagerModalProps> = ({
  isOpen,
  onClose,
  tags,
  onSaveTag,
  onDeleteTag
}) => {
  const [editingTag, setEditingTag] = useState<Partial<CustomTag>>({
    name: '',
    color: '#3B82F6',
    soundType: 'metallic_ding',
    notificationLeadMinutes: 15,
    priority: 'medium'
  });

  if (!isOpen) return null;

  const soundOptions: { id: SoundType; label: string }[] = [
    { id: 'metallic_ding', label: 'Metallic Ding (Alert)' },
    { id: 'executive_alert', label: 'Executive Double Alert' },
    { id: 'sonar_ping', label: 'Sonar Radar Ping' },
    { id: 'digital_pulse', label: 'Digital Cyber Pulse' },
    { id: 'soft_bell', label: 'Soft Bell Chime (Calm)' },
    { id: 'chime', label: 'Standard Triple Chime' },
    { id: 'marimba', label: 'Acoustic Marimba' },
    { id: 'celestial_harp', label: 'Celestial Harp Glissando' },
    { id: 'crystal_pulse', label: 'Crystal Pulse (Resonant)' },
    { id: 'glass_ping', label: 'Glass Wine Ping' },
    { id: 'singing_bowl', label: 'Tibetan Singing Bowl' },
    { id: 'deep_gong', label: 'Deep Meditative Gong' },
    { id: 'harbor_bell', label: 'Harbor Brass Bell' },
    { id: 'subtle_click', label: 'Subtle Pop Click' },
    { id: 'retro_synth', label: 'Retro 8-Bit Arcade' }
  ];

  const resetForm = () => {
    setEditingTag({
      name: '',
      color: '#10B981',
      soundType: 'soft_bell',
      notificationLeadMinutes: 10,
      priority: 'medium'
    });
  };

  const handleCreateTag = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = (editingTag.name || '').trim().replace(/^#+/, '');
    if (!cleanName) return;

    const newTag: CustomTag = {
      id: editingTag.id || `tag-${Date.now()}`,
      name: cleanName,
      color: editingTag.color || '#3B82F6',
      soundType: editingTag.soundType || 'metallic_ding',
      notificationLeadMinutes: editingTag.notificationLeadMinutes ?? 15,
      priority: editingTag.priority || 'medium'
    };

    onSaveTag(newTag);
    resetForm();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-xl sm:rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-800 shrink-0">
          <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Tag className="w-4 h-4 text-amber-400" />
            <span>Custom Tags & Audio Alerts</span>
          </h2>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {/* Create / Edit Tag Form */}
          <form onSubmit={handleCreateTag} className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                {editingTag.id ? 'Edit Quick Tag' : 'Create New Custom Tag'}
              </h3>
              {editingTag.id && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[11px] text-slate-400 hover:text-white transition-colors"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                  Tag Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. VIP Client, Urgent, Gym"
                  value={editingTag.name || ''}
                  onChange={(e) => setEditingTag({ ...editingTag, name: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                  Tag Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={editingTag.color || '#3B82F6'}
                    onChange={(e) => setEditingTag({ ...editingTag, color: e.target.value })}
                    className="w-8 h-8 rounded border-none cursor-pointer bg-transparent"
                  />
                  <span className="text-xs font-mono text-slate-300">{editingTag.color}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                  Notification Lead Time
                </label>
                <select
                  value={editingTag.notificationLeadMinutes ?? 15}
                  onChange={(e) => setEditingTag({ ...editingTag, notificationLeadMinutes: parseInt(e.target.value, 10) })}
                  className="w-full px-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value={0}>At exact time of event</option>
                  <option value={5}>5 minutes before</option>
                  <option value={10}>10 minutes before</option>
                  <option value={15}>15 minutes before</option>
                  <option value={30}>30 minutes before</option>
                  <option value={60}>1 hour before</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                  Custom Sound Chime
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={editingTag.soundType || 'metallic_ding'}
                    onChange={(e) => setEditingTag({ ...editingTag, soundType: e.target.value as SoundType })}
                    className="flex-1 px-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    {soundOptions.map(s => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => playSound(editingTag.soundType || 'metallic_ding')}
                    title="Test Sound Chime"
                    className="p-2 bg-indigo-950 text-indigo-400 border border-indigo-800 rounded-lg hover:bg-indigo-900 transition-colors shrink-0"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors shadow-sm"
            >
              {editingTag.id ? 'Update Quick Tag' : 'Add Custom Tag Rule'}
            </button>
          </form>

          {/* Existing Tag List */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Active Custom Tag Rules ({tags.length})
            </h3>

            <div className="space-y-2">
              {tags.map(tag => (
                <div
                  key={tag.id}
                  className="p-3 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: tag.color }}
                    />
                    <div>
                      <h4 className="text-xs font-bold text-white">{tag.name}</h4>
                      <p className="text-[10px] text-slate-400 font-mono">
                        Notifies {tag.notificationLeadMinutes === 0 ? 'at time of event' : `${tag.notificationLeadMinutes}m before`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => playSound(tag.soundType)}
                      title={`Play ${tag.soundType}`}
                      className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-indigo-400 transition-colors flex items-center gap-1 text-[10px]"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Test Chime</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditingTag({ ...tag })}
                      title="Edit tag"
                      className={`p-1.5 rounded transition-colors ${
                        editingTag.id === tag.id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-800 hover:bg-indigo-600/80 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        const deleted = await onDeleteTag(tag.id);
                        if (deleted !== false && editingTag.id === tag.id) resetForm();
                      }}
                      title="Delete tag"
                      className="p-1.5 rounded bg-slate-800 hover:bg-red-950 text-slate-500 hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
