import { useEffect, useState } from 'preact/hooks';
import { Plus, X } from 'lucide-preact';
import { createCustomList, decodeListShare } from '../../lib/mylists';
import { loadMeta, type MetaRow } from '../../lib/search';
import { showToast } from '../../lib/toast';
import MyListsView from './MyListsView';

/** Standalone My Lists page (bottom-nav 5th tab). */
export default function ListsHome() {
  const [meta, setMeta] = useState<Record<string, MetaRow> | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    loadMeta().then(setMeta).catch(() => {});

    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('import_list');
    if (!code) return;
    const decoded = decodeListShare(code);
    if (decoded) {
      const list = createCustomList(decoded.title, decoded.description, decoded.songIds);
      showToast(`Imported "${list.title}" with ${list.songIds.length} songs!`);
      setTick((n) => n + 1);
    } else {
      showToast("That share link isn't a valid list");
    }
    window.history.replaceState({}, '', window.location.pathname);
  }, []);

  const onCreate = (e: Event) => {
    e.preventDefault();
    if (!title.trim()) return;
    const created = createCustomList(title, desc);
    setTitle('');
    setDesc('');
    setCreateOpen(false);
    setTick((n) => n + 1);
    showToast(`Created "${created.title}"`);
  };

  return (
    <div class="lists-home">
      <header class="sets-home__head">
        <h1>My lists</h1>
        <div class="sets-home__toolbar">
          <button type="button" class="btn btn--primary" onClick={() => setCreateOpen(true)}>
            <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>New list</span>
          </button>
        </div>
      </header>

      <MyListsView key={tick} meta={meta} />

      {createOpen ? (
        <div class="modal-backdrop" onClick={() => setCreateOpen(false)}>
          <div class="modal-card" onClick={(e) => e.stopPropagation()}>
            <div class="modal-head">
              <h3>Create Custom Church Songbook</h3>
              <button type="button" class="btn-close" onClick={() => setCreateOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={onCreate}>
              <div class="form-group">
                <label>List Title (e.g. Sunday Regulars, Choir Songs)</label>
                <input
                  type="text"
                  placeholder="Church Song List Title"
                  required
                  value={title}
                  onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-group">
                <label>Description / Church Note</label>
                <textarea
                  placeholder="Regular songs for weekly church gatherings..."
                  rows={2}
                  value={desc}
                  onInput={(e) => setDesc((e.target as HTMLTextAreaElement).value)}
                />
              </div>
              <div class="modal-foot">
                <button type="button" class="abtn" onClick={() => setCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" class="abtn pri">
                  Create list
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
