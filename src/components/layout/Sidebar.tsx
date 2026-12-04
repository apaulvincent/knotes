import ClassOutlinedIcon from '@mui/icons-material/ClassOutlined';
import { Avatar, Box, Button, Chip, CircularProgress, Divider, IconButton, InputAdornment, ListItem, ListItemButton, TextField, Tooltip, Typography } from '@mui/material';
import { format } from 'date-fns';
import { User } from 'firebase/auth';
import { PanelLeftClose, Pin, Search, Trash2, Check, Copy, Archive, ArchiveRestore, Sun, Moon, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSettings } from '../../contexts/SettingsContext';
import { useThemeContext } from '../../contexts/ThemeContext';
import { Category, Note } from '../../types/note';
import { getPlainPreviewText } from '../../utils/math';
import Logo from '../common/Logo';
import Masonry from '@mui/lab/Masonry';
import { motion, AnimatePresence } from 'framer-motion';


interface SidebarProps {
    notes: Note[];
    categories: Category[];
    selectedNoteId: string | null;
    onNoteSelect: (id: string) => void;
    onTogglePin: (id: string, currentStatus: boolean) => void;
    onDeleteNote: (id: string) => void;
    onDuplicateNote: (id: string) => void;
    onToggleArchive: (id: string, currentStatus: boolean) => void;
    user: User | null;
    onProfileClick: () => void;
    hasMore: boolean;
    onLoadMore: () => void;
    loading: boolean;
    error: string | null;
    isSidebarOpen: boolean;
    onToggleSidebar: () => void;
}

const Sidebar = ({
    notes,
    categories,
    selectedNoteId,
    onNoteSelect,
    onTogglePin,
    onDeleteNote,
    onDuplicateNote,
    onToggleArchive,
    user,
    onProfileClick,
    hasMore,
    onLoadMore,
    loading,
    error,
    isSidebarOpen,
    onToggleSidebar
}: SidebarProps) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { sidebarSettings, updateSidebarSettings } = useSettings();
    const { resolvedMode, setMode } = useThemeContext();
    const [searchQuery, setSearchQuery] = useState('');
    const observerRef = useRef<HTMLDivElement | null>(null);
    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const [noteToDelete, setNoteToDelete] = useState<string | null>(null);

    const [sidebarWidth, setSidebarWidth] = useState(sidebarSettings.width);
    const [isResizing, setIsResizing] = useState(false);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                if (!isSidebarOpen) {
                    onToggleSidebar();
                }
                setTimeout(() => {
                    searchInputRef.current?.focus();
                    searchInputRef.current?.select();
                }, 50);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isSidebarOpen, onToggleSidebar]);

    const startResizing = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        setIsResizing(true);
    }, []);

    const stopResizing = useCallback(() => {
        setIsResizing(false);
        updateSidebarSettings({ width: sidebarWidth });
    }, [sidebarWidth, updateSidebarSettings]);

    const resize = useCallback(
        (e: MouseEvent) => {
            if (isResizing) {
                const newWidth = e.clientX;
                const maxWidth = window.innerWidth * 0.7;
                if (newWidth >= 300 && newWidth <= maxWidth) {
                    setSidebarWidth(newWidth);
                } else if (newWidth > maxWidth) {
                    setSidebarWidth(maxWidth);
                } else if (newWidth < 300) {
                    setSidebarWidth(300);
                }
            }
        },
        [isResizing]
    );

    useEffect(() => {
        if (isResizing) {
            document.addEventListener('mousemove', resize);
            document.addEventListener('mouseup', stopResizing);
        }
        return () => {
            document.removeEventListener('mousemove', resize);
            document.removeEventListener('mouseup', stopResizing);
        };
    }, [isResizing, resize, stopResizing]);

    useEffect(() => {
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting && hasMore && !loading && searchQuery === '') {
                    onLoadMore();
                }
            },
            { threshold: 1.0 }
        );

        if (observerRef.current) {
            observer.observe(observerRef.current);
        }

        return () => observer.disconnect();
    }, [hasMore, loading, onLoadMore, searchQuery]);

    const filteredNotes = notes.filter(note => {
        const query = searchQuery.trim().toLowerCase();
        if (!query) return true;
        const plainContent = getPlainPreviewText(note.content, note.content.length).toLowerCase();
        return (
            note.title.toLowerCase().includes(query) ||
            plainContent.includes(query)
        );
    });

    return (
        <Box
            className="no-print"
            sx={{
                width: { xs: isSidebarOpen ? 300 : 0, sm: isSidebarOpen ? sidebarWidth : 0 },
                minWidth: { xs: isSidebarOpen ? 300 : 0, sm: isSidebarOpen ? sidebarWidth : 0 },
                height: '100vh',
                borderRight: 'none',
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: 'background.paper',
                overflow: 'hidden',
                transition: isResizing ? 'none' : 'width 0.3s ease, min-width 0.3s ease, transform 0.3s ease',
                position: { xs: 'absolute', sm: 'relative' },
                zIndex: { xs: 1300, sm: 'auto' },
                boxShadow: { xs: isSidebarOpen ? 3 : 0, sm: 0 },
                transform: { 
                    xs: isSidebarOpen ? 'translateX(0)' : 'translateX(-100%)', 
                    sm: 'none' 
                },
                visibility: {
                    xs: isSidebarOpen ? 'visible' : 'hidden',
                    sm: 'visible'
                }
            }}
        >
            {/* Resizer */}
            <Box
                onMouseDown={startResizing}
                sx={{
                    width: '4px',
                    cursor: 'col-resize',
                    position: 'absolute',
                    top: 0,
                    right: 0,
                    bottom: 0,
                    zIndex: 100,
                    backgroundColor: isResizing ? 'primary.main' : 'transparent',
                    borderRight: isSidebarOpen ? '1px solid' : 'none',
                    borderColor: 'divider',
                    '&:hover': {
                        backgroundColor: 'primary.light',
                    },
                    display: { xs: 'none', sm: 'block' }
                }}
            />

            {/* Header with Space Name */}
            <Box sx={{ p: 2, pb: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box
                    onClick={() => navigate('/notes')}
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                        cursor: 'pointer',
                        opacity: isSidebarOpen ? 1 : 0,
                        '&:hover': { opacity: 0.8 }
                    }}
                >
                    <Logo size={24} />
                    <Typography
                        variant="h6"
                        sx={{
                            fontWeight: 800,
                            color: 'primary.main',
                            letterSpacing: '-0.02em',
                        }}
                    >
                        KNotes
                    </Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
                    <Tooltip title="Categories">
                        <IconButton
                            size="small"
                            onClick={() => navigate('/categories')}
                            sx={{ color: 'text.secondary', opacity: isSidebarOpen ? 1 : 0 }}
                        >
                            <ClassOutlinedIcon sx={{ fontSize: 18 }} />
                        </IconButton>
                    </Tooltip>
                    <Tooltip title={location.pathname === '/archive' ? "Active Notes" : "Archive"}>
                        <IconButton
                            size="small"
                            onClick={() => navigate(location.pathname === '/archive' ? '/notes' : '/archive')}
                            sx={{ color: location.pathname === '/archive' ? 'primary.main' : 'text.secondary', opacity: isSidebarOpen ? 1 : 0 }}
                        >
                            <Archive size={18} />
                        </IconButton>
                    </Tooltip>
                    <Tooltip title={resolvedMode === 'dark' ? "Switch to Light Mode" : "Switch to Dark Mode"}>
                        <IconButton
                            size="small"
                            onClick={() => setMode(resolvedMode === 'dark' ? 'light' : 'dark')}
                            sx={{ color: 'text.secondary', opacity: isSidebarOpen ? 1 : 0 }}
                        >
                            {resolvedMode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                        </IconButton>
                    </Tooltip>
                    <Tooltip title="Close Sidebar">
                        <IconButton size="small" onClick={onToggleSidebar} sx={{ color: 'text.secondary' }}>
                            <PanelLeftClose size={18} />
                        </IconButton>
                    </Tooltip>
                </Box>
            </Box>

            <Box sx={{ px: 1, mt: 1, mb: 2 }}>
                <TextField
                    fullWidth
                    size="small"
                    inputRef={searchInputRef}
                    placeholder="Search notes..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Escape' && searchQuery) {
                            e.preventDefault();
                            setSearchQuery('');
                        }
                    }}
                    variant="outlined"
                    InputProps={{
                        startAdornment: (
                            <InputAdornment position="start">
                                <Search size={16} color="#94a3b8" />
                            </InputAdornment>
                        ),
                        endAdornment: searchQuery ? (
                            <InputAdornment position="end">
                                <Tooltip title="Clear search (Esc)">
                                    <IconButton
                                        size="small"
                                        onClick={() => {
                                            setSearchQuery('');
                                            searchInputRef.current?.focus();
                                        }}
                                        sx={{ p: 0.5, color: 'text.secondary', '&:hover': { color: 'text.primary' } }}
                                    >
                                        <X size={14} />
                                    </IconButton>
                                </Tooltip>
                            </InputAdornment>
                        ) : (
                            <InputAdornment position="end">
                                <Typography
                                    variant="caption"
                                    sx={{
                                        fontSize: '10px',
                                        fontWeight: 600,
                                        color: 'text.disabled',
                                        border: '1px solid',
                                        borderColor: 'divider',
                                        borderRadius: 1,
                                        px: 0.6,
                                        py: 0.2,
                                        userSelect: 'none',
                                        display: { xs: 'none', sm: 'inline-block' },
                                        lineHeight: 1
                                    }}
                                >
                                    {typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl+K'}
                                </Typography>
                            </InputAdornment>
                        ),
                        sx: {
                            borderRadius: 1.5,
                            fontSize: '0.875rem',
                            color: 'text.primary',
                            backgroundColor: 'background.default',
                            '& .MuiOutlinedInput-notchedOutline': {
                                borderColor: 'divider',
                            },
                            '&:hover .MuiOutlinedInput-notchedOutline': {
                                borderColor: 'primary.main',
                            },
                            '& .MuiInputBase-input::placeholder': {
                                color: 'text.disabled',
                                opacity: 1,
                            }
                        }
                    }}
                />
            </Box>

            <Divider sx={{ opacity: 0.6 }} />

            {/* Notes List Section */}
            <Box sx={{ flexGrow: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', p: 1, pt: 0, width: '100%', boxSizing: 'border-box' }}>
                <Masonry
                    columns={Math.max(1, Math.floor(sidebarWidth / 200))}
                    spacing={1}
                >
                    <AnimatePresence mode="popLayout" initial={false}>
                    {filteredNotes.map((note) => {
                        let firstImage = null;
                        const imgMatches = [...note.content.matchAll(/<img([^>]+)>/gi)];
                        for (const match of imgMatches) {
                            const attrs = match[1];
                            const srcMatch = attrs.match(/src=["'](.*?)["']/i);
                            if (!srcMatch) continue;
                            
                            const src = srcMatch[1];
                            const isSmallWidthAttr = /width=["']?(\d+)["']?/i.test(attrs) && parseInt(attrs.match(/width=["']?(\d+)["']?/i)![1], 10) < 100;
                            const isSmallStyleWidth = /width:\s*(\d+)px/i.test(attrs) && parseInt(attrs.match(/width:\s*(\d+)px/i)![1], 10) < 100;
                            const isIconClass = /class=["'][^"']*(emoji|icon)[^"']*["']/i.test(attrs);
                            const isDataSvg = src.startsWith('data:image/svg');
                            const isSvgFile = /\.svg$/i.test(src.split('?')[0]);
                            const isEmojiUrl = /twemoji|emoji/i.test(src);
                            
                            if (isSmallWidthAttr || isSmallStyleWidth || isIconClass || isDataSvg || isSvgFile || isEmojiUrl) {
                                continue;
                            }
                            
                            firstImage = src;
                            break;
                        }


                        return (
                        <motion.div
                            key={note.id}
                            layout
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.1 } }}
                            transition={{
                                type: "spring",
                                stiffness: 500,
                                damping: 30,
                                mass: 1
                            }}
                        >
                        <ListItem disablePadding sx={{ 
                            display: 'block', 
                            width: '100%'
                        }}>
                            <ListItemButton
                                selected={selectedNoteId === note.id}
                                onClick={() => onNoteSelect(note.id)}
                                sx={{
                                    borderRadius: 2,
                                    flexDirection: 'column',
                                    alignItems: 'flex-start',
                                    p: 2,
                                    overflow: 'hidden',
                                    border: '1px solid',
                                    borderColor: selectedNoteId === note.id ? 'primary.light' : 'divider',
                                    backgroundColor: selectedNoteId === note.id ? 'background.default' : 'transparent',
                                    '&.Mui-selected': {
                                        backgroundColor: 'background.default',
                                        '&:hover': { backgroundColor: 'background.default' },
                                    },
                                    '&:hover': {
                                        backgroundColor: 'action.hover',
                                        borderColor: selectedNoteId === note.id ? 'primary.light' : 'divider',
                                    },
                                    transition: 'all 0.2s ease',
                                    '& .pin-button': {
                                        opacity: note.isPinned ? 1 : 0,
                                        transition: 'opacity 0.2s ease',
                                    },
                                    '& .delete-button': {
                                        opacity: 0,
                                        transition: 'opacity 0.2s ease',
                                    },
                                    '&:hover .pin-button, &:hover .delete-button': {
                                        opacity: 1,
                                    },
                                }}
                            >
                                {firstImage && (
                                    <Box
                                        sx={{
                                            mt: -2,
                                            mx: -2,
                                            mb: 1.5,
                                            width: 'calc(100% + 32px)',
                                            flexShrink: 0,
                                            backgroundColor: 'divider',
                                        }}
                                    >
                                        <img 
                                            src={firstImage} 
                                            alt="Note cover" 
                                            onError={(e) => {
                                                (e.target as HTMLImageElement).parentElement!.style.display = 'none';
                                            }}
                                            style={{
                                                width: '100%',
                                                maxHeight: 200,
                                                minHeight: 100,
                                                objectFit: 'cover',
                                                display: 'block'
                                            }} 
                                        />
                                    </Box>
                                )}
                                <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', width: '100%', mb: 0.5 }}>
                                    <Typography
                                        variant="subtitle2"
                                        sx={{
                                            fontWeight: 700,
                                            color: selectedNoteId === note.id ? 'primary.main' : 'text.primary',
                                        }}
                                    >
                                        {note.title || 'Untitled'}
                                    </Typography>
                                    <Tooltip title={note.isPinned ? "Unpin" : "Pin"}>
                                        <IconButton
                                            className="pin-button"
                                            size="small"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onTogglePin(note.id, note.isPinned);
                                            }}
                                            sx={{
                                                ml: 1,
                                                mt: -0.5,
                                                mr: -1,
                                                color: note.isPinned ? 'primary.main' : 'text.disabled',
                                                transform: note.isPinned ? 'none' : 'rotate(-45deg)',
                                                '&:hover': { 
                                                    color: 'primary.main',
                                                    transform: 'none'
                                                },
                                                transition: 'all 0.2s ease'
                                            }}
                                        >
                                            <Pin size={14} fill={note.isPinned ? 'currentColor' : 'none'} />
                                        </IconButton>
                                    </Tooltip>
                                </Box>
                                {sidebarSettings.showPreviewText && (
                                    <Typography
                                        variant="caption"
                                        color="text.secondary"
                                        sx={{
                                            display: '-webkit-box',
                                            WebkitLineClamp: 5,
                                            WebkitBoxOrient: 'vertical',
                                            overflow: 'hidden',
                                            lineHeight: 1.5,
                                            mb: 1,
                                            opacity: 0.8,
                                            wordBreak: 'break-all'
                                        }}
                                    >
                                        {getPlainPreviewText(note.content) || 'No additional content'}
                                    </Typography>
                                )}
                                <Box sx={{ 
                                    display: 'flex', 
                                    flexDirection: 'column', 
                                    width: '100%', 
                                    gap: 0.5, 
                                    position: 'relative',
                                    minHeight: sidebarSettings.showDate ? 44 : 28
                                }}>
                                    {sidebarSettings.showDate && (
                                        <Typography variant="caption" sx={{ color: 'text.disabled', fontWeight: 600, fontSize: '10px' }}>
                                            {note.updatedAt ? format(note.updatedAt.toDate(), 'MMM dd') : 'Just now'}
                                        </Typography>
                                    )}
                                    <Box
                                        className="delete-button"
                                        sx={{
                                            position: 'absolute',
                                            top: sidebarSettings.showDate ? 16 : 0,
                                            right: -8,
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 0.5,
                                            zIndex: 10
                                        }}
                                    >
                                        {noteToDelete === note.id ? (
                                            <Tooltip title="Click again to confirm">
                                                <IconButton
                                                    size="small"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        onDeleteNote(note.id);
                                                        setNoteToDelete(null);
                                                    }}
                                                    onMouseLeave={() => setNoteToDelete(null)}
                                                    onBlur={() => setNoteToDelete(null)}
                                                    sx={{
                                                        color: 'error.main',
                                                        '&:hover': { color: 'error.dark' }
                                                    }}
                                                >
                                                    <Check size={14} />
                                                </IconButton>
                                            </Tooltip>
                                        ) : (
                                            <>
                                                <Tooltip title={note.isArchived ? "Unarchive Note" : "Archive Note"}>
                                                    <IconButton
                                                        size="small"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onToggleArchive(note.id, !!note.isArchived);
                                                        }}
                                                        sx={{
                                                            color: 'text.disabled',
                                                            '&:hover': { color: 'primary.main' }
                                                        }}
                                                    >
                                                        {note.isArchived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                                                    </IconButton>
                                                </Tooltip>
                                                <Tooltip title="Duplicate Note">
                                                    <IconButton
                                                        size="small"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onDuplicateNote(note.id);
                                                        }}
                                                        sx={{
                                                            color: 'text.disabled',
                                                            '&:hover': { color: 'primary.main' }
                                                        }}
                                                    >
                                                        <Copy size={13} />
                                                    </IconButton>
                                                </Tooltip>
                                                <Tooltip title="Delete Note">
                                                    <IconButton
                                                        size="small"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setNoteToDelete(note.id);
                                                        }}
                                                        sx={{
                                                            color: 'text.disabled',
                                                            '&:hover': { color: 'error.main' }
                                                        }}
                                                    >
                                                        <Trash2 size={14} />
                                                    </IconButton>
                                                </Tooltip>
                                            </>
                                        )}
                                    </Box>
                                    {sidebarSettings.showCategories && note.categoryIds?.some(catId => categories.some(c => c.id === catId)) && (
                                        <Box sx={{ 
                                            display: 'flex', 
                                            gap: 0.5, 
                                            flexWrap: 'wrap', 
                                            pr: 4,
                                            pt: 3.5 // Pushes pills down to sit cleanly below the absolute controls box
                                        }}>
                                            {note.categoryIds?.map(catId => {
                                                const category = categories.find(c => c.id === catId);
                                                if (!category) return null;
                                                return (
                                                    <Chip
                                                        key={catId}
                                                        label={category.name}
                                                        size="small"
                                                        color="primary"
                                                        variant="filled"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            navigate(`/categories/${category.id}`);
                                                        }}
                                                        sx={{
                                                            height: 16,
                                                            fontSize: '9px',
                                                            fontWeight: 700,
                                                            color: '#fff',
                                                            cursor: 'pointer',
                                                            '& .MuiChip-label': { px: 1 }
                                                        }}
                                                    />
                                                );
                                            })}
                                        </Box>
                                    )}
                                </Box>
                            </ListItemButton>
                        </ListItem>
                        </motion.div>
                        );
                    })}
                    </AnimatePresence>
                </Masonry>

                {error && (
                    <Box sx={{ p: 4, textAlign: 'center' }}>
                        <Typography variant="body2" color="error" sx={{ mb: 1, fontWeight: 700 }}>
                            Error loading notes
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            {error.includes('index') ? (
                                <>
                                    This query requires a Firestore index. Check the browser console and click the link to create it.
                                </>
                            ) : error}
                        </Typography>
                    </Box>
                )}

                {filteredNotes.length === 0 && !loading && !error && (
                    <Box sx={{ p: 3, textAlign: 'center' }}>
                        {searchQuery ? (
                            <Box sx={{ py: 3, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5, fontWeight: 500 }}>
                                    No notes found matching "{searchQuery}"
                                </Typography>
                                <Button
                                    size="small"
                                    variant="outlined"
                                    onClick={() => {
                                        setSearchQuery('');
                                        searchInputRef.current?.focus();
                                    }}
                                    sx={{ textTransform: 'none', fontSize: '0.75rem', borderRadius: 1.5 }}
                                >
                                    Clear search
                                </Button>
                            </Box>
                        ) : null}
                    </Box>
                )}

                {/* Lazy Load Sentinel */}
                {hasMore && searchQuery === '' && (
                    <Box
                        ref={observerRef}
                        sx={{
                            p: 2,
                            display: 'flex',
                            justifyContent: 'center',
                            alignItems: 'center',
                            minHeight: 60,
                            width: '100%'
                        }}
                    >
                        {loading && <CircularProgress size={24} />}
                    </Box>
                )}
            </Box>


            <Divider />

            {/* Profile Section */}
            <Box sx={{ p: 2 }}>
                <Box
                    onClick={onProfileClick}
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                        cursor: 'pointer',
                        p: 1,
                        borderRadius: 2,
                        transition: 'background-color 0.2s',
                        '&:hover': {
                            backgroundColor: 'action.hover'
                        }
                    }}
                >
                    <Avatar
                        src={user?.photoURL || ''}
                        sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: '0.875rem' }}
                    >
                        {user?.displayName?.[0] || 'U'}
                    </Avatar>
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {user?.displayName || 'User'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '11px' }}>
                            {user?.email}
                        </Typography>
                    </Box>
                </Box>
            </Box>
        </Box>
    );
};

export default Sidebar;
