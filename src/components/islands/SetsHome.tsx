import { useEffect, useMemo, useState } from 'preact/hooks';
import { EllipsisVertical, Pencil, Play, Plus, Share2, Trash2 } from 'lucide-preact';
import { t } from '../../i18n';
import {
  deleteSet,
  duplicateSet,
  getSets,
  hydrateSets,
  listenSetsChanged,
  pastSets,
  serviceLabel,
  setActive,
  songItems,
  undoDeleteSet,
  upcomingSets,
  type WorshipSet,
} from '../../lib/sets';
import { loadMeta, type MetaRow } from '../../lib/search';
import { showToast } from '../../lib/toast';
import NewSetDialog from './NewSetDialog';
import SetsCalendar from './SetsCalendar';
import ShareSheet from './ShareSheet';
import MyListsView from './MyListsView';
import { decodeListShare, createCustomList } from '../../lib/mylists';
import { BookMarked, X } from 'lucide-preact';

type Tab = 'list' | 'mylists' | 'calendar';

function dateParts(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y!, (m ?? 1) - 1, d ?? 1);
  const weekday = new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(dt).toUpperCase();
  const month = new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(dt).toUpperCase();
  return { weekday, day: String(d).padStart(2, '0'), month };
}

function SetCard({
  set,
  past,
  next,
  meta,
  openId,
  onToggle,
  onAskDelete,
  onShare,
}: {
  set: WorshipSet;
  past?: boolean;
  next?: boolean;
  meta: Record<string, MetaRow> | null;
  openId: string | null;
  onToggle: (id: string) => void;
  onAskDelete: (set: WorshipSet) => void;
  onShare: (set: WorshipSet) => void;
}) {
  const songs = songItems(set);
  const n = songs.length;
  const parts = dateParts(set.date);
  const expanded = openId === set.id;
  const [menu, setMenu] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const isThisSunday = !past && set.date >= today && set.date <= addDays(today, 6);

  const editHref = `/sets/edit/?id=${encodeURIComponent(set.id)}`;
  const singHref = songs[0] ? `/song/${songs[0].songId}/?set=${encodeURIComponent(set.id)}&i=0` : editHref;

  return (
    <article
      class={[
        'scard',
        next ? 'scard--next' : '',
        past ? 'scard--past' : '',
        expanded ? 'scard--open' : 'scard--closed',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <button
        type="button"
        class="scard__date"
        aria-label={set.date}
        onClick={() => {
          setActive(set.id);
          onToggle(set.id);
          document.querySelector('.desktop-set')?.classList.add('is-open');
          document.querySelector('.desktop-set-drawer-backdrop')?.classList.add('is-open');
        }}
      >
        <i>{parts.weekday}</i>
        <b>{parts.day}</b>
        <i>{parts.month}</i>
      </button>
      <button
        type="button"
        class="scard__body"
        onClick={() => {
          setActive(set.id);
          onToggle(set.id);
          document.querySelector('.desktop-set')?.classList.add('is-open');
          document.querySelector('.desktop-set-drawer-backdrop')?.classList.add('is-open');
        }}
      >
        <h3>{set.title}</h3>
        <div class="scard__meta">
          {isThisSunday ? 'This Sunday' : serviceLabel(set.service)}
          {set.time ? ` · ${set.time}` : ''}
        </div>
      </button>
      <div class="scard__acts">
        {!past && songs[0] ? (
          <a
            class="btn btn--primary btn--small btn--icon scard__sing"
            href={singHref}
            data-astro-reload
            aria-label="Sing"
            title="Sing"
          >
            <Play size={18} strokeWidth={1.75} aria-hidden="true" />
          </a>
        ) : null}
        <a class="btn btn--secondary btn--small btn--icon" href={editHref} aria-label="Edit" title="Edit">
          <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
        </a>
        <div class="scard__more">
          <button
            type="button"
            class="btn btn--secondary btn--small btn--icon"
            aria-label="More"
            aria-expanded={menu}
            title="More"
            onClick={() => setMenu((v) => !v)}
          >
            <EllipsisVertical size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
          {menu ? (
            <div class="scard__menu" role="menu">
              {!past && songs[0] ? (
                <a class="scard__menu-link scard__sing-menu" href={singHref} data-astro-reload role="menuitem">
                  <Play size={16} strokeWidth={1.75} aria-hidden="true" /> Sing
                </a>
              ) : null}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  onShare(set);
                }}
              >
                <Share2 size={16} strokeWidth={1.75} aria-hidden="true" /> Share
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  onAskDelete(set);
                }}
              >
                <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" /> Delete
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {expanded ? (
        <div class="scard__expand">
          <div class="scard__meta">
            <span class="pill">{serviceLabel(set.service)}</span>
            {set.time ? `${set.time} · ` : ''}
            {set.leader ? `${set.leader} · ` : ''}
            {n === 1 ? t('set.songs.one') : t('set.songs', { n })}
          </div>
          <ul class="scard__songlist">
            {songs.slice(0, 12).map((s) => {
              const title = meta?.[s.songId]?.[0] ?? s.songId;
              const badge = meta?.[s.songId]?.[3] ?? s.book ?? '';
              return (
                <li key={s.id}>
                  {badge ? `${badge} · ` : ''}
                  {title}
                  {s.key ? ` · ${s.key}` : ''}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </article>
  );
}

function DeleteSetDialog({
  set,
  onClose,
  onConfirm,
}: {
  set: WorshipSet;
  onClose: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    document.body.classList.add('modal-open');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('modal-open');
      removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div class="modal modal--center" role="dialog" aria-modal="true" aria-labelledby="delete-set-title">
      <div class="modal__backdrop" onClick={onClose} />
      <div class="modal__card">
        <header class="modal__head">
          <h2 id="delete-set-title">{t('set.deleteTitle')}</h2>
        </header>
        <div class="modal__body">
          <p class="modal__sub">{t('set.deleteBody', { title: set.title })}</p>
        </div>
        <div class="modal__actions">
          <button type="button" class="btn btn--ghost" onClick={onClose}>
            {t('set.cancel')}
          </button>
          <button type="button" class="btn btn--primary" onClick={onConfirm}>
            {t('set.deleteConfirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y!, (m ?? 1) - 1, d ?? 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function toastWithUndo() {
  showToast(`${t('set.deleted')} · ${t('set.undo')}`);
  const undo = () => {
    undoDeleteSet();
    removeEventListener('click', onToast);
  };
  const onToast = (e: Event) => {
    const el = e.target as HTMLElement;
    if (el.closest('#toast')) undo();
  };
  addEventListener('click', onToast, { once: true });
  setTimeout(() => removeEventListener('click', onToast), 4000);
}

export default function SetsHome() {
  const [tab, setTab] = useState<Tab>('list');
  const [sets, setSets] = useState<WorshipSet[]>([]);
  const [dialog, setDialog] = useState(false);
  const [dialogDate, setDialogDate] = useState<string | undefined>(undefined);
  const [pendingDelete, setPendingDelete] = useState<WorshipSet | null>(null);
  const [shareSet, setShareSet] = useState<WorshipSet | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [meta, setMeta] = useState<Record<string, MetaRow> | null>(null);
  const [createListDialog, setCreateListDialog] = useState(false);
  const [newListTitle, setNewListTitle] = useState('');
  const [newListDesc, setNewListDesc] = useState('');
  const [month, setMonth] = useState(() => {
    const n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() };
  });

  const openNewSet = (date?: string) => {
    setDialogDate(date);
    setDialog(true);
  };

  const handleCreateListSubmit = (e: Event) => {
    e.preventDefault();
    if (!newListTitle.trim()) return;
    const created = createCustomList(newListTitle, newListDesc);
    setNewListTitle('');
    setNewListDesc('');
    setCreateListDialog(false);
    setTab('mylists');
    showToast(`Created "${created.title}"`);
  };

  useEffect(() => {
    hydrateSets();
    const refresh = () => setSets(getSets());
    refresh();
    loadMeta().then(setMeta).catch(() => {});

    // Check for ?import_list= in URL
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('import_list');
      if (code) {
        const decoded = decodeListShare(code);
        if (decoded) {
          const list = createCustomList(decoded.title, decoded.description, decoded.songIds);
          setTab('mylists');
          showToast(`Imported "${list.title}" with ${list.songIds.length} songs!`);
        } else {
          showToast("That share link isn't a valid list");
        }
        window.history.replaceState({}, '', window.location.pathname);
      }
    }

    return listenSetsChanged(refresh);
  }, []);

  const upcoming = useMemo(() => upcomingSets(), [sets]);
  const past = useMemo(() => pastSets(), [sets]);

  const useLastWeek = () => {
    const last = past[0];
    if (!last) {
      showToast(t('set.noPast'));
      return;
    }
    const copy = duplicateSet(last.id);
    if (copy) location.href = `/sets/edit/?id=${encodeURIComponent(copy.id)}`;
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    deleteSet(pendingDelete.id);
    setPendingDelete(null);
    toastWithUndo();
  };

  return (
    <div class="sets-home">
      <header class="sets-home__head">
        <h1>{t('sets.title')}</h1>
        <div class="sets-home__toolbar">
          {tab === 'mylists' ? (
            <button
              type="button"
              class="btn btn--primary"
              onClick={() => setCreateListDialog(true)}
            >
              <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>New list</span>
            </button>
          ) : tab === 'list' || tab === 'calendar' ? (
            <>
              <button type="button" class="btn btn--primary" onClick={() => openNewSet()}>
                <Plus size={18} strokeWidth={1.75} aria-hidden="true" /> {t('set.newSet')}
              </button>
              {tab === 'list' ? (
                <button
                  type="button"
                  class="btn btn--secondary"
                  onClick={useLastWeek}
                  disabled={!past.length}
                  title={!past.length ? t('set.noPast') : undefined}
                >
                  {t('set.copyLastSunday')}
                </button>
              ) : null}
            </>
          ) : null}
        </div>
        <div class="sets-home__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'list'}
            class={tab === 'list' ? 'is-active' : undefined}
            onClick={() => setTab('list')}
          >
            Sets
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'calendar'}
            class={tab === 'calendar' ? 'is-active' : undefined}
            onClick={() => setTab('calendar')}
          >
            Calendar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'mylists'}
            class={tab === 'mylists' ? 'is-active' : undefined}
            onClick={() => setTab('mylists')}
          >
            My list
          </button>
        </div>
      </header>

      {tab === 'mylists' ? (
        <MyListsView meta={meta} />
      ) : tab === 'calendar' ? (
        <SetsCalendar
          year={month.y}
          month={month.m}
          sets={sets}
          onMonthChange={(y, m) => setMonth({ y, m })}
          onPickDate={(iso) => openNewSet(iso)}
        />
      ) : (
        <>
          <section class="sets-section">
            <div class="sets-section__head">
              <h2>{t('sets.upcoming')}</h2>
              <span>{upcoming.length}</span>
            </div>
            {upcoming.length === 0 ? (
              <div class="sets-empty">{t('sets.emptyUpcoming')}</div>
            ) : (
              <div class="slist">
                {upcoming.map((s, i) => (
                  <SetCard
                    key={s.id}
                    set={s}
                    next={i === 0}
                    meta={meta}
                    openId={openId}
                    onToggle={(id) => setOpenId((cur) => (cur === id ? null : id))}
                    onAskDelete={setPendingDelete}
                    onShare={setShareSet}
                  />
                ))}
              </div>
            )}
          </section>
          <section class="sets-section">
            <div class="sets-section__head">
              <h2>{t('sets.past')}</h2>
              <span>{past.length}</span>
            </div>
            {past.length === 0 ? (
              <div class="sets-empty">{t('sets.emptyPast')}</div>
            ) : (
              <div class="slist">
                {past.map((s) => (
                  <SetCard
                    key={s.id}
                    set={s}
                    past
                    meta={meta}
                    openId={openId}
                    onToggle={(id) => setOpenId((cur) => (cur === id ? null : id))}
                    onAskDelete={setPendingDelete}
                    onShare={setShareSet}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <NewSetDialog
        open={dialog}
        initialDate={dialogDate}
        onClose={() => {
          setDialog(false);
          setDialogDate(undefined);
        }}
        onCreated={(id) => {
          location.href = `/sets/edit/?id=${encodeURIComponent(id)}`;
        }}
      />

      {pendingDelete ? (
        <DeleteSetDialog
          set={pendingDelete}
          onClose={() => setPendingDelete(null)}
          onConfirm={confirmDelete}
        />
      ) : null}

      {shareSet ? (
        <ShareSheet
          open
          set={shareSet}
          titles={Object.fromEntries(
            songItems(shareSet).map((s) => [s.songId, meta?.[s.songId]?.[0] ?? s.songId]),
          )}
          onClose={() => setShareSet(null)}
        />
      ) : null}

      {/* Quick Create Custom Song List Dialog */}
      {createListDialog ? (
        <div class="modal-backdrop" onClick={() => setCreateListDialog(false)}>
          <div class="modal-card" onClick={(e) => e.stopPropagation()}>
            <div class="modal-head">
              <h3>Create Custom Church Songbook</h3>
              <button type="button" class="btn-close" onClick={() => setCreateListDialog(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateListSubmit}>
              <div class="form-group">
                <label>List Title (e.g. Sunday Regulars, Choir Songs)</label>
                <input
                  type="text"
                  placeholder="Church Song List Title"
                  required
                  value={newListTitle}
                  onInput={(e) => setNewListTitle((e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-group">
                <label>Description / Church Note</label>
                <textarea
                  placeholder="Regular songs for weekly church gatherings..."
                  rows={2}
                  value={newListDesc}
                  onInput={(e) => setNewListDesc((e.target as HTMLTextAreaElement).value)}
                />
              </div>
              <div class="modal-foot">
                <button type="button" class="abtn" onClick={() => setCreateListDialog(false)}>
                  Cancel
                </button>
                <button type="submit" class="abtn pri">
                  Create List
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
