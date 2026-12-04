import {
    Box,
    Button,
    CssBaseline,
    Fab,
    IconButton,
    Paper, TextField,
    Tooltip,
    Typography,
    useMediaQuery,
    useTheme
} from '@mui/material';
import { format } from 'date-fns';
import { Archive, ArchiveRestore, ArrowUp, Check, Copy, CopyPlus, Download, Loader2, Pin, Plus, Printer, Save, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import AccountPage from './components/account/AccountPage';
import EmailVerification from './components/auth/EmailVerification';
import GoogleAuthenticator from './components/auth/GoogleAuthenticator';
import Login from './components/auth/Login';
import NoteEditor from './components/editor/NoteEditor';
import Layout from './components/layout/Layout';
import CategoryDirectory from './components/notes/CategoryDirectory';
import NoteCategoryChips from './components/notes/NoteCategoryChips';
import { NoteAgentDrawer } from './components/ai/NoteAgentDrawer';
import { useAuth } from './hooks/useAuth';
import { useNotes } from './hooks/useNotes';
import { Note } from './types/note';
import { convertHtmlToMarkdownWithMath } from './utils/math';

function App() {
  const {
    user,
    loading: authLoading,
    handleLogin: handleGoogleLogin,
    handleEmailSignUp,
    handleEmailSignIn,
    handlePasswordReset,
    handleSendVerificationEmail,
    handleUpdateProfile,
    handleLogout
  } = useAuth();
  const {
    notes, categories, loading: notesLoading, error: notesError, hasMore, fetchNotes,
    loadMoreNotes, resetNoteLimit, getNote, addNote, updateNote,
    deleteNote, duplicateNote, addCategory, updateCategory, deleteCategory
  } = useNotes(user?.uid);

  const { noteId, categoryId } = useParams<{ noteId?: string; categoryId?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const isAccountPage = location.pathname === '/account';
  const isCategoriesPage = location.pathname === '/categories';

  const [categoryTab, setCategoryTab] = useState('all');
  const filteredNotes = notes.filter(note => {
    if (categoryTab === 'archived') {
      return note.isArchived === true;
    } else {
      return !note.isArchived;
    }
  });
  const [activeNote, setActiveNote] = useState<Note | null>(null);
  const [isAiAgentOpen, setIsAiAgentOpen] = useState(false);
  const [noteUndoHistory, setNoteUndoHistory] = useState<Array<{ noteId: string; content: string; title: string }>>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const hasUnsavedChanges = useMemo(() => {
    if (!activeNote) return false;
    const originalNote = notes.find(n => n.id === activeNote.id);
    if (!originalNote) return false;
    return (
      activeNote.title !== originalNote.title ||
      activeNote.content !== originalNote.content ||
      JSON.stringify(activeNote.categoryIds) !== JSON.stringify(originalNote.categoryIds)
    );
  }, [activeNote, notes]);

  // Reset delete confirmation when switching notes
  useEffect(() => {
    setConfirmDelete(false);
  }, [activeNote?.id]);

  // Keep browser tab title synced with the current view/note
  useEffect(() => {
    if (isAccountPage) {
      document.title = 'Account — KNotes';
    } else if (isCategoriesPage) {
      document.title = 'Categories — KNotes';
    } else if (activeNote) {
      const noteTitle = activeNote.title?.trim() || 'Untitled';
      document.title = `${noteTitle} — KNotes`;
    } else {
      document.title = 'KNotes';
    }
  }, [activeNote, isAccountPage, isCategoriesPage]);

  const noteStats = useMemo(() => {
    if (!activeNote?.content) {
      return { words: 0, characters: 0, readingTime: 1 };
    }
    const plainText = activeNote.content
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!plainText) {
      return { words: 0, characters: 0, readingTime: 1 };
    }

    const words = plainText.split(/\s+/).filter(Boolean).length;
    const characters = plainText.length;
    const readingTime = Math.max(1, Math.ceil(words / 200));

    return { words, characters, readingTime };
  }, [activeNote?.content]);

  const updatedAtDate = useMemo(() => {
    const ts = activeNote?.updatedAt;
    if (!ts) return null;
    if (typeof ts.toDate === 'function') return ts.toDate() as Date;
    if (ts instanceof Date) return ts;
    return null;
  }, [activeNote?.updatedAt]);

  const handleCopyNote = useCallback(async () => {
    if (!activeNote) return;
    try {
      const markdown = convertHtmlToMarkdownWithMath(activeNote.content || '');
      const fullText = activeNote.title?.trim()
        ? `# ${activeNote.title.trim()}\n\n${markdown}`
        : markdown;

      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullText);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = fullText;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }

      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy note:', err);
    }
  }, [activeNote]);

  const handleDownloadNote = useCallback(() => {
    if (!activeNote) return;
    try {
      const markdown = convertHtmlToMarkdownWithMath(activeNote.content || '');
      const fullText = activeNote.title?.trim()
        ? `# ${activeNote.title.trim()}\n\n${markdown}`
        : markdown;

      const blob = new Blob([fullText], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const rawTitle = activeNote.title?.trim() || 'untitled-note';
      const safeTitle = rawTitle.replace(/[/\\?%*:|"<>]/g, '-').trim();
      link.href = url;
      link.download = `${safeTitle || 'untitled-note'}.md`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download note:', err);
    }
  }, [activeNote]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setShowScrollTop(e.currentTarget.scrollTop > 300);
  };

  const scrollToTop = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };



  // Sync category state with URL
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const categoryParam = params.get('category');

    if (categoryId) {
      setCategoryTab(categoryId);
    } else if (categoryParam) {
      setCategoryTab(categoryParam);
    } else if (location.pathname === '/archive') {
      setCategoryTab('archived');
    } else if (location.pathname === '/' || location.pathname === '/notes') {
      setCategoryTab('all');
    }
    // Note: if viewing a note directly, we keep the last selected category in the sidebar
  }, [categoryId, location.pathname, location.search]);

  // Initial Check for MFA Verification
  useEffect(() => {
    if (user) {
      // Automatically bypass MFA on localhost
      if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        setIsVerified(true);
        return;
      }

      const mfaVerifiedTime = localStorage.getItem(`mfa_verified_${user.uid}`);
      if (mfaVerifiedTime) {
        const SESSION_DURATION = 14 * 24 * 60 * 60 * 1000; // 2 weeks in milliseconds
        const now = Date.now();
        if (now - parseInt(mfaVerifiedTime) < SESSION_DURATION) {
          setIsVerified(true);
        } else {
          localStorage.removeItem(`mfa_verified_${user.uid}`);
        }
      }
    } else {
      setIsVerified(false);
    }
  }, [user]);

  // Reset note limit when category changes
  useEffect(() => {
    resetNoteLimit();
  }, [categoryTab, resetNoteLimit]);

  // Initial fetch of notes based on category state
  useEffect(() => {
    if (user && isVerified) {
      const unsubscribe = fetchNotes(categoryTab);
      return () => unsubscribe();
    }
  }, [categoryTab, fetchNotes, user, isVerified]);

  // Handle Note selection/loading from URL
  useEffect(() => {
    const loadNote = async () => {
      if (noteId && user) {
        if (activeNote && activeNote.id === noteId) return;

        const note = notes.find(n => n.id === noteId);
        if (note) {
          setActiveNote(note);
        } else {
          const fetchedNote = await getNote(noteId);
          if (fetchedNote) {
            setActiveNote(fetchedNote);
          } else {
            navigate(categoryTab === 'all' ? '/' : `/categories/${categoryTab}`);
          }
        }
      } else {
        setActiveNote(null);
      }
    };
    loadNote();
  }, [noteId, notes, getNote, navigate, categoryTab, activeNote, user]);

  const handleCategorySelect = (id: string) => {
    navigate(id === 'all' ? '/' : `/categories/${id}`);
  };

  const handleTogglePin = async (id: string, currentStatus: boolean) => {
    try {
      if (activeNote && activeNote.id === id) {
        setActiveNote(prev => prev ? { ...prev, isPinned: !currentStatus } : null);
      }
      await updateNote(id, { isPinned: !currentStatus });
    } catch (err) {
      console.error("Failed to toggle pin:", err);
    }
  };

  const handleNoteSelect = (id: string) => {
    navigate(`/notes/${id}?category=${categoryTab}`);
  };

  const handleAddNote = useCallback(async () => {
    const id = await addNote(categoryTab);
    navigate(`/notes/${id}?category=${categoryTab}`);
  }, [addNote, categoryTab, navigate]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+N, Cmd+N (Mac), or Alt+N (more reliable in browsers)
      const isNewNoteKey = e.key.toLowerCase() === 'n' && (e.ctrlKey || e.metaKey || e.altKey);
      
      if (isNewNoteKey) {
        e.preventDefault();
        e.stopPropagation();
        handleAddNote();
      }
    };

    // Use capture mode (true) to intercept the event before the browser handles it
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [handleAddNote]);

  // Warn before closing/reloading tab if edits haven't finished saving
  useEffect(() => {
    if (!hasUnsavedChanges && !isSaving) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges, isSaving]);

  // Auto-save logic
  useEffect(() => {
    if (!activeNote || isSaving || !hasUnsavedChanges) return;

    const timer = setTimeout(() => {
      handleSave();
    }, 1500); // 1.5 seconds delay before auto-save
    return () => clearTimeout(timer);
  }, [activeNote, hasUnsavedChanges, isSaving]);

  const handleSave = async () => {
    if (activeNote) {
      setIsSaving(true);
      await updateNote(activeNote.id, {
        title: activeNote.title,
        content: activeNote.content,
        categoryIds: activeNote.categoryIds
      });
      setIsSaving(false);
    }
  };

  const handleNoteCategoryChange = async (categoryIds: string[]) => {
    if (activeNote) {
      setActiveNote({ ...activeNote, categoryIds });
      await updateNote(activeNote.id, { categoryIds });
    }
  };


  
  const handleApplyAiContent = useCallback((newContent: string, newTitle?: string | null) => {
    if (!activeNote) return;
    setNoteUndoHistory(prev => [...prev, { noteId: activeNote.id, content: activeNote.content, title: activeNote.title }]);
    setActiveNote(prev => prev ? { ...prev, content: newContent, ...(newTitle ? { title: newTitle } : {}) } : null);
  }, [activeNote]);

  const handleAppendAiContent = useCallback((appendedContent: string) => {
    if (!activeNote) return;
    setNoteUndoHistory(prev => [...prev, { noteId: activeNote.id, content: activeNote.content, title: activeNote.title }]);
    const separator = activeNote.content && activeNote.content.trim() ? '<br>' : '';
    const merged = (activeNote.content || '') + separator + appendedContent;
    setActiveNote(prev => prev ? { ...prev, content: merged } : null);
  }, [activeNote]);

  const handleUndoAiContent = useCallback(() => {
    if (!activeNote || noteUndoHistory.length === 0) return;
    const historyIndex = [...noteUndoHistory].reverse().findIndex(h => h.noteId === activeNote.id);
    if (historyIndex === -1) return;
    
    const actualIndex = noteUndoHistory.length - 1 - historyIndex;
    const targetHistory = noteUndoHistory[actualIndex];
    
    setActiveNote(prev => prev ? { ...prev, content: targetHistory.content, title: targetHistory.title } : null);
    setNoteUndoHistory(prev => prev.filter((_, idx) => idx !== actualIndex));
  }, [activeNote, noteUndoHistory]);

  const handleDeleteNote = async () => {
    if (activeNote) {
      const idToDelete = activeNote.id;
      const otherNotes = filteredNotes.filter(n => n.id !== idToDelete);

      if (otherNotes.length > 0) {
        // Select the first available note
        navigate(`/notes/${otherNotes[0].id}?category=${categoryTab}`);
      } else {
        setActiveNote(null);
        navigate(categoryTab === 'all' ? '/' : (categoryTab === 'archived' ? '/archive' : `/categories/${categoryTab}`));
      }

      await deleteNote(idToDelete);
    }
  };

  const handleToggleArchive = async (id: string, currentStatus: boolean) => {
    try {
      const pendingFields =
        activeNote && activeNote.id === id && hasUnsavedChanges
          ? {
              title: activeNote.title,
              content: activeNote.content,
              categoryIds: activeNote.categoryIds
            }
          : {};

      if (noteId === id) {
        const otherNotes = filteredNotes.filter(n => n.id !== id);
        if (otherNotes.length > 0) {
          navigate(`/notes/${otherNotes[0].id}?category=${categoryTab}`);
        } else {
          setActiveNote(null);
          navigate(categoryTab === 'all' ? '/' : (categoryTab === 'archived' ? '/archive' : `/categories/${categoryTab}`));
        }
      }
      await updateNote(id, { ...pendingFields, isArchived: !currentStatus });
    } catch (err) {
      console.error("Failed to toggle archive:", err);
    }
  };

  const handleDuplicateNote = async (id: string) => {
    try {
      if (activeNote && activeNote.id === id && hasUnsavedChanges) {
        await updateNote(activeNote.id, {
          title: activeNote.title,
          content: activeNote.content,
          categoryIds: activeNote.categoryIds
        });
      }
      const newId = await duplicateNote(id);
      if (newId) {
        navigate(`/notes/${newId}?category=${categoryTab}`);
      }
    } catch (err) {
      console.error("Failed to duplicate note:", err);
    }
  };

  // Keyboard Shortcut: Ctrl + S to Save
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeNote, handleSave]);



  if (authLoading) {
    return (
      <Box sx={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'background.default' }}>
        <Loader2 size={48} className="animate-spin" color="#6366f1" />
      </Box>
    );
  }

  if (!user) {
    return (
      <Login
        onGoogleLogin={handleGoogleLogin}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onPasswordReset={handlePasswordReset}
      />
    );
  }

  if (!user.emailVerified) {
    return (
      <EmailVerification
        email={user.email}
        onResend={handleSendVerificationEmail}
        onLogout={handleLogout}
      />
    );
  }

  if (!isVerified) {
    return (
      <GoogleAuthenticator
        user={user}
        onVerified={() => {
          localStorage.setItem(`mfa_verified_${user.uid}`, Date.now().toString());
          setIsVerified(true);
        }}
      />
    );
  }

  return (
    <>
      <CssBaseline />
      <Layout
        notes={filteredNotes}
        categories={categories}
        selectedNoteId={noteId || null}
        onNoteSelect={handleNoteSelect}
        onTogglePin={handleTogglePin}
        onDeleteNote={(id: string) => {
          if (noteId === id) {
            const otherNotes = filteredNotes.filter(n => n.id !== id);
            if (otherNotes.length > 0) {
              navigate(`/notes/${otherNotes[0].id}?category=${categoryTab}`);
            } else {
              navigate(categoryTab === 'all' ? '/' : (categoryTab === 'archived' ? '/archive' : `/categories/${categoryTab}`));
            }
          }
          deleteNote(id);
        }}
        onDuplicateNote={handleDuplicateNote}
        onToggleArchive={handleToggleArchive}
        user={user}
        onProfileClick={() => navigate('/account')}
        hasMore={hasMore}
        onLoadMore={loadMoreNotes}
        loading={notesLoading}
        error={notesError}
      >
        <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', m: 0 }}>
          {isAccountPage ? (
            <Box sx={{ flexGrow: 1, overflowY: 'auto' }}>
              <AccountPage user={user} onLogout={handleLogout} onUpdateProfile={handleUpdateProfile} />
            </Box>
          ) : activeNote ? (
            <>
            <Paper
              elevation={0}
              sx={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                borderRadius: 1,
                backgroundColor: 'background.paper',
                overflow: 'hidden',
                position: 'relative'
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  p: { xs: 1.5, sm: 3 },
                   pb: { xs: 1, sm: 2 },
                   pl: { xs: 1.5, sm: 3 }, // Restored compact padding from edge-to-edge
                   gap: { xs: 1, sm: 1.5 },
                  bgcolor: 'background.paper',
                  zIndex: 11,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.01)'
                }}
              >
                <Box className="no-print" sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, pl: { xs: '40px', sm: 0 } }}>
                  <NoteCategoryChips
                    categories={categories}
                    selectedCategoryIds={activeNote.categoryIds || []}
                    onCategoryChange={handleNoteCategoryChange}
                    onAddCategory={addCategory}
                  />

                  <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.5, sm: 1 }, pt: 0.5 }}>
                    <Tooltip title={activeNote.isPinned ? "Unpin Note" : "Pin Note"}>
                      <IconButton
                        onClick={() => handleTogglePin(activeNote.id, !!activeNote.isPinned)}
                        size="small"
                        sx={{
                          p: { xs: 0.5, sm: 1 },
                          color: activeNote.isPinned ? 'primary.main' : 'text.secondary',
                          transform: activeNote.isPinned ? 'none' : 'rotate(-45deg)',
                          transition: 'all 0.2s ease',
                          '&:hover': {
                            color: 'primary.main',
                            transform: 'none'
                          }
                        }}
                      >
                        <Pin size={18} fill={activeNote.isPinned ? 'currentColor' : 'none'} />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Duplicate Note">
                      <IconButton
                        onClick={() => handleDuplicateNote(activeNote.id)}
                        size="small"
                        sx={{
                          p: { xs: 0.5, sm: 1 },
                          color: 'text.secondary',
                          '&:hover': { color: 'primary.main' }
                        }}
                      >
                        <CopyPlus size={18} />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title={activeNote.isArchived ? "Unarchive Note" : "Archive Note"}>
                      <IconButton
                        onClick={() => handleToggleArchive(activeNote.id, !!activeNote.isArchived)}
                        size="small"
                        sx={{
                          p: { xs: 0.5, sm: 1 },
                          color: activeNote.isArchived ? 'primary.main' : 'text.secondary',
                          '&:hover': { color: 'primary.main' }
                        }}
                      >
                        {activeNote.isArchived ? <ArchiveRestore size={18} /> : <Archive size={18} />}
                      </IconButton>
                    </Tooltip>
                    <Tooltip title={isCopied ? "Copied markdown!" : "Copy Note as Markdown"}>
                      <IconButton
                        onClick={handleCopyNote}
                        size="small"
                        sx={{
                          p: { xs: 0.5, sm: 1 },
                          color: isCopied ? 'success.main' : 'text.secondary',
                          '&:hover': { color: isCopied ? 'success.main' : 'primary.main' }
                        }}
                      >
                        {isCopied ? <Check size={18} /> : <Copy size={18} />}
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Download Note (.md)">
                      <IconButton
                        onClick={handleDownloadNote}
                        size="small"
                        sx={{
                          p: { xs: 0.5, sm: 1 },
                          color: 'text.secondary',
                          '&:hover': { color: 'primary.main' }
                        }}
                      >
                        <Download size={18} />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Print / Export PDF">
                      <IconButton
                        onClick={() => window.print()}
                        size="small"
                        sx={{
                          p: { xs: 0.5, sm: 1 },
                          color: 'text.secondary',
                          '&:hover': { color: 'primary.main' }
                        }}
                      >
                        <Printer size={18} />
                      </IconButton>
                    </Tooltip>
                    {confirmDelete ? (
                      <Tooltip title="Click again to confirm delete">
                        <IconButton
                          onClick={() => {
                            setConfirmDelete(false);
                            handleDeleteNote();
                          }}
                          onMouseLeave={() => setConfirmDelete(false)}
                          onBlur={() => setConfirmDelete(false)}
                          color="error"
                          size="small"
                          sx={{
                            p: { xs: 0.5, sm: 1 },
                            bgcolor: 'error.main',
                            color: 'white',
                            '&:hover': { bgcolor: 'error.dark' }
                          }}
                        >
                          <Check size={18} />
                        </IconButton>
                      </Tooltip>
                    ) : (
                      <Tooltip title="Delete Note">
                        <IconButton
                          onClick={() => setConfirmDelete(true)}
                          color="error"
                          size="small"
                          sx={{ p: { xs: 0.5, sm: 1 } }}
                        >
                          <Trash2 size={18} />
                        </IconButton>
                      </Tooltip>
                    )}
                    {isMobile ? (
                      <Tooltip title="Save Note">
                        <IconButton
                          onClick={handleSave}
                          disabled={isSaving}
                          sx={{ 
                            bgcolor: 'primary.main',
                            color: 'white',
                            '&:hover': { bgcolor: 'primary.dark' },
                            '&.Mui-disabled': { bgcolor: 'action.disabledBackground', color: 'action.disabled' },
                            width: 32,
                            height: 32,
                            p: 0
                          }}
                        >
                          {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                        </IconButton>
                      </Tooltip>
                    ) : (
                      <Button
                        variant="contained"
                        startIcon={<Save size={16} color="white" />}
                        onClick={handleSave}
                        disabled={isSaving}
                        size="small"
                        sx={{ 
                          whiteSpace: 'nowrap', 
                          minWidth: '90px', 
                          px: 2,
                          fontSize: '0.875rem',
                          color: 'white' 
                        }}
                      >
                        {isSaving ? '...' : 'Save'}
                      </Button>
                    )}
                  </Box>
                </Box>

                <TextField
                  fullWidth
                  className="print-note-title"
                  variant="standard"
                  placeholder="Note Title"
                  value={activeNote.title}
                  onChange={(e) => setActiveNote({ ...activeNote, title: e.target.value })}
                  InputProps={{
                    disableUnderline: true,
                    sx: {
                      fontSize: { xs: '1.25rem', sm: '1.75rem' },
                      fontWeight: 700,
                      color: 'inherit'
                    }
                  }}
                  sx={{
                    '& .MuiInputBase-input': {
                      color: 'text.primary',
                      p: 0
                    }
                  }}
                />

                <Box
                  className="no-print"
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 0.75,
                    userSelect: 'none',
                    opacity: 0.85
                  }}
                >
                  <Typography
                    variant="caption"
                    sx={{
                      color: 'text.secondary',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.75,
                      fontSize: '0.75rem'
                    }}
                  >
                    <span>{noteStats.words} {noteStats.words === 1 ? 'word' : 'words'}</span>
                    <span>•</span>
                    <span>{noteStats.characters.toLocaleString()} characters</span>
                    <span>•</span>
                    <span>{noteStats.readingTime} min read</span>
                    <span>•</span>
                    <Box
                      component="span"
                      sx={{
                        color: isSaving ? 'primary.main' : hasUnsavedChanges ? 'warning.main' : 'success.main',
                        fontWeight: 500
                      }}
                    >
                      {isSaving ? 'Saving...' : hasUnsavedChanges ? 'Unsaved' : 'Saved'}
                    </Box>
                    {updatedAtDate && (
                      <>
                        <span>•</span>
                        <Tooltip title={`Last edited ${format(updatedAtDate, 'MMMM d, yyyy h:mm a')}`}>
                          <span>Updated {format(updatedAtDate, 'MMM d, h:mm a')}</span>
                        </Tooltip>
                      </>
                    )}
                  </Typography>
                </Box>
              </Box>

              <Box 
                ref={scrollContainerRef}
                onScroll={handleScroll}
                sx={{ flexGrow: 1, overflowY: 'auto', scrollBehavior: 'smooth' }}
              >
                <NoteEditor
                  key={activeNote.id}
                  content={activeNote.content}
                  onChange={(content) => setActiveNote({ ...activeNote, content })}
                  onOpenAiAgent={() => setIsAiAgentOpen(true)}
                  isAiAgentOpen={isAiAgentOpen}
                />
              </Box>
            </Paper>
              <NoteAgentDrawer
                isOpen={isAiAgentOpen}
                onClose={() => setIsAiAgentOpen(false)}
                noteTitle={activeNote.title}
                noteContent={activeNote.content}
                onApplyContent={handleApplyAiContent}
                onAppendContent={handleAppendAiContent}
                canUndo={noteUndoHistory.some(h => h.noteId === activeNote.id)}
                onUndo={handleUndoAiContent}
              />
            </>
          ) : isCategoriesPage ? (
            <Box sx={{ flexGrow: 1, overflowY: 'auto' }}>
              <CategoryDirectory 
                categories={categories} 
                onCategorySelect={(id) => handleCategorySelect(id || 'all')} 
                onUpdateCategory={updateCategory}
                onDeleteCategory={deleteCategory}
              />
            </Box>
          ) : (
            <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 4, textAlign: 'center' }}>
                <Typography variant="h4" sx={{ fontWeight: 800, color: 'text.primary', mb: 2 }}>
                    Welcome to KNotes
                </Typography>
                <Typography variant="body1" color="text.secondary" sx={{ mb: 4, maxWidth: 400 }}>
                    Select a note from the sidebar to start reading, or create a brand new note to capture your thoughts.
                </Typography>
                <Button 
                    variant="contained" 
                    color="primary" 
                    size="large"
                    startIcon={<Plus size={20} />} 
                    onClick={handleAddNote}
                    sx={{ borderRadius: '8px', px: 4, py: 1.5, fontWeight: 600 }}
                >
                    Create New Note
                </Button>
            </Box>
          )}
        </Box>

        {!isAccountPage && (
          <Box className="no-print" sx={{
            position: 'fixed',
            bottom: { xs: 20, sm: 32 },
            right: { xs: 20, sm: 32 },
            display: 'flex',
            flexDirection: 'column-reverse',
            gap: 2,
            alignItems: 'center',
            zIndex: 1100
          }}>
            <Tooltip title="New Note" placement="left">
              <Fab
                color="primary"
                aria-label="add"
                onClick={handleAddNote}
                size={isMobile ? "medium" : "large"}
                sx={{
                  boxShadow: '0 8px 16px rgba(99, 102, 241, 0.4)',
                  '&:hover': {
                    transform: 'scale(1.1)',
                    transition: 'transform 0.2s'
                  }
                }}
              >
                <Plus size={isMobile ? 24 : 28} color="white" />
              </Fab>
            </Tooltip>

            <Box id="editor-mic-slot" sx={{ display: 'contents' }} />

            {showScrollTop && (
              <Tooltip title="Scroll to Top" placement="left">
                <Fab
                  color="secondary"
                  size="small"
                  onClick={scrollToTop}
                  sx={{
                    bgcolor: 'background.paper',
                    color: 'text.secondary',
                    '&:hover': {
                      bgcolor: 'action.hover',
                      color: 'primary.main',
                      transform: 'scale(1.1)'
                    },
                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                    transition: 'all 0.2s'
                  }}
                >
                  <ArrowUp size={20} />
                </Fab>
              </Tooltip>
            )}
          </Box>
        )}
      </Layout>
    </>
  );
}

export default App;
