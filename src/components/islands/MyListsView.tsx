import { useEffect, useState } from 'preact/hooks';
import {
  BookMarked,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit2,
  EllipsisVertical,
  ExternalLink,
  FileText,
  Link,
  ListMusic,
  Plus,
  Printer,
  Share2,
  Trash2,
  X,
} from 'lucide-preact';
import {
  addSongToCustomList,
  createCustomList,
  deleteCustomList,
  formatListPlainText,
  formatListWhatsAppText,
  getMyLists,
  listImportUrl,
  printCustomList,
  printCustomListLyrics,
  removeSongFromCustomList,
  updateCustomList,
  type CustomSongList,
} from '../../lib/mylists';
import { menuPlacement, type MenuPlacement } from '../../lib/menu-placement';
import { copyText, shareLink } from '../../lib/share';
import { whatsappShareUrl } from '../../lib/whatsapp-text';
import { showToast } from '../../lib/toast';
import type { MetaRow } from '../../lib/search';
import SongsPicker from './SongsPicker';

function songTitle(meta: Record<string, MetaRow> | null, id: string): string {
  return meta?.[id]?.[0] || id;
}

function songBadge(meta: Record<string, MetaRow> | null, id: string): string {
  return meta?.[id]?.[3] || '';
}

export default function MyListsView({
  meta,
}: {
  meta: Record<string, MetaRow> | null;
}) {
  const [ready, setReady] = useState(false);
  const [lists, setLists] = useState<CustomSongList[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [shareList, setShareList] = useState<CustomSongList | null>(null);
  const [editList, setEditList] = useState<CustomSongList | null>(null);
  const [pickingListId, setPickingListId] = useState<string | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [menuPlace, setMenuPlace] = useState<MenuPlacement>('down');
  const [songMenuKey, setSongMenuKey] = useState<string | null>(null);
  const [songMenuPlace, setSongMenuPlace] = useState<MenuPlacement>('down');
  const [canNativeShare, setCanNativeShare] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setCanNativeShare(typeof navigator !== 'undefined' && !!navigator.share);
  }, []);

  useEffect(() => {
    const next = getMyLists();
    setLists(next);
    setExpandedId((cur) => cur ?? next[0]?.id ?? null);
    setReady(true);
    const handler = () => setLists(getMyLists());
    window.addEventListener('stuti:mylists:changed', handler);
    return () => window.removeEventListener('stuti:mylists:changed', handler);
  }, []);

  useEffect(() => {
    if (!menuOpenId && !songMenuKey) return;
    const close = () => {
      setMenuOpenId(null);
      setSongMenuKey(null);
    };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuOpenId, songMenuKey]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://stutisong.in';
  const metaMap = meta ?? {};

  const handleCreate = (e: Event) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const created = createCustomList(newTitle, newDesc);
    setNewTitle('');
    setNewDesc('');
    setCreateOpen(false);
    setExpandedId(created.id);
    showToast(`Created "${created.title}"`);
  };

  const handleSaveEdit = (e: Event) => {
    e.preventDefault();
    if (!editList || !editList.title.trim()) return;
    updateCustomList(editList.id, {
      title: editList.title.trim(),
      description: editList.description?.trim(),
    });
    setEditList(null);
    showToast('List updated');
  };

  const handleDelete = (list: CustomSongList) => {
    if (!confirm(`Delete "${list.title}"?`)) return;
    deleteCustomList(list.id);
    if (expandedId === list.id) {
      const remaining = lists.filter((l) => l.id !== list.id);
      setExpandedId(remaining[0]?.id ?? null);
    }
    showToast(`Deleted "${list.title}"`);
  };

  const handleCopyLink = async (list: CustomSongList) => {
    await copyText(listImportUrl(list, origin), 'Share link copied');
  };

  const handleCopyText = async (list: CustomSongList) => {
    await copyText(formatListPlainText(list, metaMap), 'Song list copied');
  };

  const handlePrintList = (list: CustomSongList) => {
    try {
      printCustomList(list, metaMap);
    } catch {
      showToast('Could not open print window — allow pop-ups');
    }
  };

  const handlePrintLyrics = async (list: CustomSongList) => {
    if (!list.songIds.length) {
      showToast('Add songs before printing lyrics');
      return;
    }
    if (exporting) return;
    setExporting(true);
    showToast('Preparing lyrics…');
    try {
      await printCustomListLyrics(list, metaMap);
    } catch {
      showToast('Could not open print window — allow pop-ups');
    } finally {
      setExporting(false);
    }
  };

  const currentPickingList = lists.find((l) => l.id === pickingListId);

  if (!ready) {
    return (
      <div class="mylists-page">
        <p class="empty-hint" style={{ marginTop: 24 }}>
          Loading lists…
        </p>
      </div>
    );
  }

  return (
    <div class="mylists-page">
      {lists.length === 0 ? (
        <div class="empty-state" style={{ marginTop: 24 }}>
          <BookMarked size={48} strokeWidth={1.5} color="var(--gold)" />
          <h3>No Lists Created Yet</h3>
          <p>Create custom church songbooks to keep your Sunday regulars and choir songs organized.</p>
          <button
            type="button"
            class="btn btn--primary"
            onClick={() => setCreateOpen(true)}
            style={{ marginTop: 12 }}
          >
            <Plus size={18} strokeWidth={1.75} /> + Create First List
          </button>
        </div>
      ) : (
        <div class="mylists-cards-stack">
          {lists.map((list, listIdx) => {
            const isExpanded = expandedId === list.id;
            const isMenuOpen = menuOpenId === list.id;
            return (
              <article key={list.id} class={`mylist-card ${isExpanded ? 'is-open' : 'is-closed'}`}>
                <div
                  class="mylist-card__head"
                  onClick={() => setExpandedId(isExpanded ? null : list.id)}
                >
                  <div class="mylist-card__serial">{listIdx + 1}</div>
                  <div class="mylist-card__info">
                    <h3 class="mylist-card__title">{list.title}</h3>
                    <div class="mylist-card__meta">
                      <span class="song-count">
                        {list.songIds.length} {list.songIds.length === 1 ? 'song' : 'songs'}
                      </span>
                      {list.description ? <span class="bullet">·</span> : null}
                      {list.description ? <span class="desc-preview">{list.description}</span> : null}
                    </div>
                  </div>
                  <div class="mylist-card__actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      class="btn-icon-v3 btn-share"
                      title="Share list"
                      aria-label="Share list"
                      onClick={() => setShareList(list)}
                    >
                      <Share2 size={16} />
                    </button>

                    <div class="mylist-menu-wrapper">
                      <button
                        type="button"
                        class="btn-icon-v3 btn-more"
                        title="More options"
                        aria-label="List options"
                        aria-expanded={isMenuOpen}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSongMenuKey(null);
                          if (isMenuOpen) {
                            setMenuOpenId(null);
                            return;
                          }
                          setMenuPlace(menuPlacement(e.currentTarget.getBoundingClientRect()));
                          setMenuOpenId(list.id);
                        }}
                      >
                        <EllipsisVertical size={17} />
                      </button>
                      {isMenuOpen ? (
                        <div
                          class={
                            menuPlace === 'up'
                              ? 'mylist-dropdown-menu mylist-dropdown-menu--up'
                              : 'mylist-dropdown-menu'
                          }
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            class="dropdown-item"
                            onClick={() => {
                              setMenuOpenId(null);
                              setEditList(list);
                            }}
                          >
                            <Edit2 size={15} />
                            <span>Edit name & notes</span>
                          </button>
                          <button
                            type="button"
                            class="dropdown-item"
                            onClick={() => {
                              setMenuOpenId(null);
                              setShareList(list);
                            }}
                          >
                            <Share2 size={15} />
                            <span>Share & export…</span>
                          </button>
                          <button
                            type="button"
                            class="dropdown-item dropdown-item--danger"
                            onClick={() => {
                              setMenuOpenId(null);
                              handleDelete(list);
                            }}
                          >
                            <Trash2 size={15} />
                            <span>Delete list</span>
                          </button>
                        </div>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      class="btn-icon-v3 btn-toggle"
                      aria-label={isExpanded ? 'Collapse' : 'Expand'}
                      onClick={() => setExpandedId(isExpanded ? null : list.id)}
                    >
                      {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </button>
                  </div>
                </div>

                {isExpanded ? (
                  <div class="mylist-card__body">
                    <div class="mylist-add-bar">
                      <button
                        type="button"
                        class="btn-add-song"
                        onClick={() => setPickingListId(list.id)}
                      >
                        <Plus size={16} strokeWidth={2} />
                        <span>Add Song to this list</span>
                      </button>
                    </div>

                    {list.songIds.length === 0 ? (
                      <div class="empty-list-prompt">
                        <ListMusic size={32} strokeWidth={1.5} color="var(--ribbon)" />
                        <p>No songs in this list yet.</p>
                        <button
                          type="button"
                          class="btn btn--secondary"
                          onClick={() => setPickingListId(list.id)}
                          style={{ marginTop: 8 }}
                        >
                          <Plus size={16} /> Pick Songs from Book
                        </button>
                      </div>
                    ) : (
                      <ol class="mylist-songs-ordered">
                        {list.songIds.map((id, sIdx) => {
                          const title = songTitle(meta, id);
                          const bookTag = songBadge(meta, id);
                          const songKey = `${list.id}:${id}`;
                          const songOpen = songMenuKey === songKey;
                          return (
                            <li key={id} class="mylist-song-row">
                              <span class="song-num">{sIdx + 1}.</span>
                              <a href={`/song/${id}/`} class="song-title-link">
                                <span class="song-native">{title}</span>
                                {bookTag ? <span class="song-book-badge">{bookTag}</span> : null}
                              </a>
                              <div class="song-row-acts mylist-menu-wrapper">
                                <button
                                  type="button"
                                  class="btn-icon-v3 btn-more"
                                  title="Song options"
                                  aria-label="Song options"
                                  aria-expanded={songOpen}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMenuOpenId(null);
                                    if (songOpen) {
                                      setSongMenuKey(null);
                                      return;
                                    }
                                    setSongMenuPlace(
                                      menuPlacement(e.currentTarget.getBoundingClientRect()),
                                    );
                                    setSongMenuKey(songKey);
                                  }}
                                >
                                  <EllipsisVertical size={16} />
                                </button>
                                {songOpen ? (
                                  <div
                                    class={
                                      songMenuPlace === 'up'
                                        ? 'mylist-dropdown-menu mylist-dropdown-menu--song mylist-dropdown-menu--up'
                                        : 'mylist-dropdown-menu mylist-dropdown-menu--song'
                                    }
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <a class="dropdown-item" href={`/song/${id}/`}>
                                      <ExternalLink size={15} />
                                      <span>Open song</span>
                                    </a>
                                    <button
                                      type="button"
                                      class="dropdown-item"
                                      onClick={() => {
                                        setSongMenuKey(null);
                                        void copyText(
                                          `${origin}/song/${id}/`,
                                          'Song link copied',
                                        );
                                      }}
                                    >
                                      <Link size={15} />
                                      <span>Copy song link</span>
                                    </button>
                                    <button
                                      type="button"
                                      class="dropdown-item dropdown-item--danger"
                                      onClick={() => {
                                        setSongMenuKey(null);
                                        removeSongFromCustomList(list.id, id);
                                        showToast('Removed from list');
                                      }}
                                    >
                                      <Trash2 size={15} />
                                      <span>Remove from list</span>
                                    </button>
                                  </div>
                                ) : null}
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {pickingListId && currentPickingList ? (
        <SongsPicker
          open={true}
          excludeIds={currentPickingList.songIds}
          allowMulti={false}
          onClose={() => setPickingListId(null)}
          onPick={(pick) => {
            const added = addSongToCustomList(currentPickingList.id, pick.songId);
            if (added) {
              showToast(`✓ Added "${pick.title}" to ${currentPickingList.title}`);
              return true;
            }
            showToast('Song is already in this list');
            return false;
          }}
        />
      ) : null}

      {createOpen ? (
        <div class="modal-backdrop" onClick={() => setCreateOpen(false)}>
          <div class="modal-card" onClick={(e) => e.stopPropagation()}>
            <div class="modal-head">
              <h3>Create Custom Church Songbook</h3>
              <button type="button" class="btn-close" onClick={() => setCreateOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div class="form-group">
                <label>List Title</label>
                <input
                  type="text"
                  placeholder="e.g. Sunday Regulars, Youth Songs, Choir"
                  required
                  value={newTitle}
                  onInput={(e) => setNewTitle((e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-group">
                <label>Description / Church Note (Optional)</label>
                <textarea
                  placeholder="Weekly songs used for prayer and worship..."
                  rows={2}
                  value={newDesc}
                  onInput={(e) => setNewDesc((e.target as HTMLTextAreaElement).value)}
                />
              </div>
              <div class="modal-foot">
                <button type="button" class="abtn" onClick={() => setCreateOpen(false)}>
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

      {editList ? (
        <div class="modal-backdrop" onClick={() => setEditList(null)}>
          <div class="modal-card" onClick={(e) => e.stopPropagation()}>
            <div class="modal-head">
              <h3>Edit List Details</h3>
              <button type="button" class="btn-close" onClick={() => setEditList(null)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit}>
              <div class="form-group">
                <label>Title</label>
                <input
                  type="text"
                  required
                  value={editList.title}
                  onInput={(e) =>
                    setEditList({ ...editList, title: (e.target as HTMLInputElement).value })
                  }
                />
              </div>
              <div class="form-group">
                <label>Description</label>
                <textarea
                  rows={2}
                  value={editList.description || ''}
                  onInput={(e) =>
                    setEditList({
                      ...editList,
                      description: (e.target as HTMLTextAreaElement).value,
                    })
                  }
                />
              </div>
              <div class="modal-foot">
                <button type="button" class="abtn" onClick={() => setEditList(null)}>
                  Cancel
                </button>
                <button type="submit" class="abtn pri">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {shareList ? (
        <div class="modal-backdrop" onClick={() => setShareList(null)}>
          <div class="modal-card" onClick={(e) => e.stopPropagation()}>
            <div class="modal-head">
              <h3>Share "{shareList.title}"</h3>
              <button type="button" class="btn-close" onClick={() => setShareList(null)}>
                <X size={20} />
              </button>
            </div>
            <p class="muted" style={{ fontSize: 14, marginBottom: 12 }}>
              Offline share link (works without cloud). Longer lists make a longer link — nothing is
              uploaded automatically.
            </p>
            <div class="share-options-grid share-options-grid--tiles">
              <a
                class="share-tile-btn"
                href={whatsappShareUrl(formatListWhatsAppText(shareList, metaMap, origin))}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span class="share-tile-btn__icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="22" height="22">
                    <path
                      fill="#25D366"
                      d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"
                    />
                  </svg>
                </span>
                <span>WhatsApp</span>
              </a>
              <button
                type="button"
                class="share-tile-btn"
                onClick={() => void handleCopyLink(shareList)}
              >
                <span class="share-tile-btn__icon">
                  <Link size={22} strokeWidth={1.75} />
                </span>
                <span>Copy link</span>
              </button>
              {canNativeShare ? (
                <button
                  type="button"
                  class="share-tile-btn"
                  onClick={() =>
                    void shareLink({
                      title: shareList.title,
                      text: formatListWhatsAppText(shareList, metaMap, origin),
                      url: listImportUrl(shareList, origin),
                    })
                  }
                >
                  <span class="share-tile-btn__icon">
                    <Share2 size={22} strokeWidth={1.75} />
                  </span>
                  <span>Share…</span>
                </button>
              ) : null}
              <button
                type="button"
                class="share-tile-btn"
                onClick={() => void handleCopyText(shareList)}
              >
                <span class="share-tile-btn__icon">
                  <Copy size={22} strokeWidth={1.75} />
                </span>
                <span>Copy list</span>
              </button>
              <button
                type="button"
                class="share-tile-btn"
                onClick={() => handlePrintList(shareList)}
              >
                <span class="share-tile-btn__icon">
                  <Printer size={22} strokeWidth={1.75} />
                </span>
                <span>List PDF</span>
              </button>
              <button
                type="button"
                class="share-tile-btn"
                disabled={exporting || !shareList.songIds.length}
                onClick={() => void handlePrintLyrics(shareList)}
              >
                <span class="share-tile-btn__icon">
                  <FileText size={22} strokeWidth={1.75} />
                </span>
                <span>Lyrics PDF</span>
              </button>
            </div>
            <div class="modal-foot">
              <button type="button" class="abtn" onClick={() => setShareList(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
