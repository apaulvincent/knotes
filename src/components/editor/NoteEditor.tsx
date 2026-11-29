import { Box, ButtonGroup, Dialog, DialogContent, Divider, IconButton, Menu, MenuItem, Paper, TextField, Tooltip, Typography, useMediaQuery, useTheme, Fab } from '@mui/material';
import { Color } from '@tiptap/extension-color';
import { Highlight } from '@tiptap/extension-highlight';
import { Link } from '@tiptap/extension-link';
import { Table } from '@tiptap/extension-table';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableRow } from '@tiptap/extension-table-row';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { TextStyle } from '@tiptap/extension-text-style';
import { Underline } from '@tiptap/extension-underline';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { common, createLowlight } from 'lowlight';
import {
  AlertCircle,
  AlertTriangle,
  Bold,
  CheckCircle,
  ChevronDown,
  Code,
  FileCode,
  FileText,
  Heading1, Heading2, Heading3, Heading4, Heading5, Heading6,
  Info,
  Italic,
  Link as LinkIcon,
  List, ListOrdered,
  ListTodo,
  Minus,
  MoreHorizontal,
  Palette,
  Quote as QuoteIcon,
  Redo,
  RemoveFormatting,
  Strikethrough,
  Table as TableIcon,
  Type,
  Underline as UnderlineIcon,
  Undo,
  X,
  GripVertical,
  Mic,
  MicOff,
  Sparkles
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { deleteFile, uploadFile } from '../../services/storage';
import {
  convertHtmlToMarkdownWithMath,
  parseMarkdownWithMath,
  preprocessHtmlMath,
} from '../../utils/math';
import { Callout } from './extensions/Callout';
import { CodeBlockEnhanced } from './extensions/CodeBlockEnhanced';
import { MathBlock, MathInline, transformPastedMathSlice } from './extensions/MathExtension';
import { ResizableImage } from './extensions/ResizableImage';
import { BlockMarker } from './extensions/BlockMarker';

const lowlight = createLowlight(common);

interface NoteEditorProps {
    content: string;
    onChange: (content: string) => void;
    editable?: boolean;
    onFocusChange?: (isFocused: boolean) => void;
    onOpenAiAgent?: () => void;
    isAiAgentOpen?: boolean;
}

const NoteEditor = ({ content, onChange, editable = true, onFocusChange, onOpenAiAgent, isAiAgentOpen }: NoteEditorProps) => {
    const [previewImage, setPreviewImage] = useState<string | null>(null);
    const [isEditorFocused, setIsEditorFocused] = useState(false);
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    const toolbarRef = useRef<HTMLDivElement>(null);
    const [isCompact, setIsCompact] = useState(isMobile);
    const [showSecondLayer, setShowSecondLayer] = useState(false);
    const [isMarkdownMode, setIsMarkdownMode] = useState(false);
    const [markdownContent, setMarkdownContent] = useState('');
    const lastMarkdownHtmlRef = useRef<string | null>(null);
    const normalizedContent = useMemo(() => preprocessHtmlMath(content), [content]);
    const [hoveredNode, setHoveredNode] = useState<{ top: number, pos: number, height: number } | null>(null);
    const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(() => typeof document !== 'undefined' ? document.getElementById('editor-mic-slot') : null);
    const savedScrollTopRef = useRef<number | null>(null);
    const scrollParentRef = useRef<HTMLElement | null>(null);

    const getScrollParent = (node: HTMLElement | null): HTMLElement | null => {
        if (!node) return null;
        let parent = node.parentElement;
        while (parent) {
            const style = window.getComputedStyle(parent);
            if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
                return parent;
            }
            parent = parent.parentElement;
        }
        return null;
    };

    const handleOpenPreview = (src: string, targetNode?: HTMLElement | null) => {
        const parent = getScrollParent(targetNode || editor?.view?.dom || null);
        if (parent) {
            scrollParentRef.current = parent;
            savedScrollTopRef.current = parent.scrollTop;
        }
        setPreviewImage(src);
    };

    const handleClosePreview = () => {
        const parent = scrollParentRef.current;
        const savedTop = savedScrollTopRef.current;
        setPreviewImage(null);
        if (parent && savedTop !== null) {
            requestAnimationFrame(() => {
                parent.scrollTop = savedTop;
            });
            setTimeout(() => {
                parent.scrollTop = savedTop;
            }, 50);
        }
    };

    useEffect(() => {
        if (!portalTarget) {
            setPortalTarget(document.getElementById('editor-mic-slot'));
        }
    }, [portalTarget]);

    useEffect(() => {
        if (isMobile) {
            setIsCompact(true);
            return;
        }

        const observer = new ResizeObserver((entries) => {
            for (let entry of entries) {
                setIsCompact(entry.contentRect.width < 700);
            }
        });

        if (toolbarRef.current) {
            observer.observe(toolbarRef.current);
        }

        return () => observer.disconnect();
    }, [isMobile]);

    const iconSize = isCompact ? 18 : 20;

    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                codeBlock: false,
            }),
            ResizableImage.configure({
                allowBase64: false,
            }),
            Link.configure({
                openOnClick: true,
                HTMLAttributes: {
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    class: 'editor-link',
                },
            }),
            Underline,
            CodeBlockEnhanced.configure({
                lowlight,
            }),
            TextStyle,
            Color,
            Highlight.configure({ multicolor: true }),
            Table.configure({
                resizable: true,
            }),
            TableRow,
            TableHeader,
            TableCell,
            TaskList,
            TaskItem.configure({
                nested: true,
            }),
            Callout,
            BlockMarker,
            MathInline,
            MathBlock,
        ],
        content: normalizedContent,
        onUpdate: ({ editor }) => {
            onChange(editor.getHTML());
        },
        onFocus: () => {
            setIsEditorFocused(true);
            onFocusChange?.(true);
        },
        onBlur: () => {
            setTimeout(() => {
                setIsEditorFocused(false);
                onFocusChange?.(false);
            }, 200);
        },
        editable: editable,
        editorProps: {
            transformPastedHTML: (html) => preprocessHtmlMath(html),
            transformPasted: (slice, view, plain) => transformPastedMathSlice(slice, view, plain),
            handlePaste: (_view, event) => {
                const items = Array.from(event.clipboardData?.items || []);
                const imageItem = items.find(item => item.type.startsWith('image/'));
                
                if (imageItem) {
                    const file = imageItem.getAsFile();
                    if (file) {
                        event.preventDefault();
                        const svgString = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" stroke="#6366f1" stroke-width="8" fill="none" stroke-dasharray="180 50"><animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="1s" repeatCount="indefinite"/></circle></svg>`;
                        const base64Svg = `data:image/svg+xml;base64,${btoa(svgString)}`;
                        const placeholderUrl = `${base64Svg}#upload_${Math.random().toString(36).substring(2, 9)}`;

                        if (editor) {
                            editor.chain().focus().setImage({ src: placeholderUrl }).run();
                        }

                        uploadFile(file).then(url => {
                            if (editor) {
                                // Find and replace the placeholder node
                                editor.state.doc.descendants((node, pos) => {
                                    if (node.type.name === 'image' && node.attrs.src === placeholderUrl) {
                                        const transaction = editor.state.tr.setNodeMarkup(pos, undefined, {
                                            ...node.attrs,
                                            src: url
                                        });
                                        editor.view.dispatch(transaction);
                                        return false; // Stop traversing
                                    }
                                });
                            }
                        }).catch(err => {
                            console.error("Paste upload failed:", err);
                            if (editor) {
                                // Remove placeholder on failure
                                editor.state.doc.descendants((node, pos) => {
                                    if (node.type.name === 'image' && node.attrs.src === placeholderUrl) {
                                        const transaction = editor.state.tr.delete(pos, pos + node.nodeSize);
                                        editor.view.dispatch(transaction);
                                        return false; // Stop traversing
                                    }
                                });
                            }
                        });
                        return true;
                    }
                }
                return false;
            },
            handleDrop: (_view, event) => {
                const files = Array.from(event.dataTransfer?.files || []);
                const imageFile = files.find(file => file.type.startsWith('image/'));
                
                if (imageFile) {
                    event.preventDefault();
                    const svgString = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" stroke="#6366f1" stroke-width="8" fill="none" stroke-dasharray="180 50"><animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="1s" repeatCount="indefinite"/></circle></svg>`;
                    const base64Svg = `data:image/svg+xml;base64,${btoa(svgString)}`;
                    const placeholderUrl = `${base64Svg}#upload_${Math.random().toString(36).substring(2, 9)}`;

                    if (editor) {
                        editor.chain().focus().setImage({ src: placeholderUrl }).run();
                    }

                    uploadFile(imageFile).then(url => {
                        if (editor) {
                            // Find and replace the placeholder node
                            editor.state.doc.descendants((node, pos) => {
                                if (node.type.name === 'image' && node.attrs.src === placeholderUrl) {
                                    const transaction = editor.state.tr.setNodeMarkup(pos, undefined, {
                                        ...node.attrs,
                                        src: url
                                    });
                                    editor.view.dispatch(transaction);
                                    return false; // Stop traversing
                                }
                            });
                        }
                    }).catch(err => {
                        console.error("Drop upload failed:", err);
                        if (editor) {
                            // Remove placeholder on failure
                            editor.state.doc.descendants((node, pos) => {
                                if (node.type.name === 'image' && node.attrs.src === placeholderUrl) {
                                    const transaction = editor.state.tr.delete(pos, pos + node.nodeSize);
                                    editor.view.dispatch(transaction);
                                    return false; // Stop traversing
                                }
                            });
                        }
                    });
                    return true;
                }
                return false;
            }
        },
    });

    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const [anchorElColor, setAnchorElColor] = useState<null | HTMLElement>(null);
    const [anchorElTable, setAnchorElTable] = useState<null | HTMLElement>(null);
    const [anchorElCallout, setAnchorElCallout] = useState<null | HTMLElement>(null);
    const [anchorElFormat, setAnchorElFormat] = useState<null | HTMLElement>(null);
    const [anchorElList, setAnchorElList] = useState<null | HTMLElement>(null);

    const [isRecording, setIsRecording] = useState(false);
    const [interimTranscript, setInterimTranscript] = useState('');
    const recognitionRef = useRef<any>(null);

    const toggleRecording = () => {
        if (isRecording) {
            recognitionRef.current?.stop();
            setIsRecording(false);
            setInterimTranscript('');
            return;
        }

        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert('Speech recognition is not supported in this browser. Try Chrome or Safari.');
            return;
        }

        if (!recognitionRef.current) {
            const recognition = new SpeechRecognition();
            recognition.continuous = true;
            recognition.interimResults = true;
            
            recognition.onstart = () => setIsRecording(true);
            
            recognition.onresult = (event: any) => {
                let finalTranscript = '';
                let currentInterim = '';
                
                for (let i = event.resultIndex; i < event.results.length; ++i) {
                    if (event.results[i].isFinal) {
                        finalTranscript += event.results[i][0].transcript + ' ';
                    } else {
                        currentInterim += event.results[i][0].transcript;
                    }
                }
                
                setInterimTranscript(currentInterim);
                
                if (finalTranscript && editor) {
                    setTimeout(() => {
                        editor.commands.insertContent(finalTranscript);
                    }, 0);
                }
            };

            recognition.onerror = (event: any) => {
                console.error('Speech recognition error', event.error);
                if (event.error !== 'no-speech') {
                    setIsRecording(false);
                    setInterimTranscript('');
                }
            };
            
            recognition.onend = () => {
                setIsRecording(false);
                setInterimTranscript('');
            };
            recognitionRef.current = recognition;
        }
        
        recognitionRef.current.start();
    };

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (recognitionRef.current) {
                recognitionRef.current.stop();
            }
        };
    }, []);

    const handleFormatClick = (event: React.MouseEvent<HTMLButtonElement>) => {
        setAnchorElFormat(event.currentTarget);
    };

    const handleListClick = (event: React.MouseEvent<HTMLButtonElement>) => {
        setAnchorElList(event.currentTarget);
    };

    const handleFormatClose = () => {
        setAnchorElFormat(null);
    };

    const handleListClose = () => {
        setAnchorElList(null);
    };

    const handleHeadingClick = (event: React.MouseEvent<HTMLButtonElement>) => {
        setAnchorEl(event.currentTarget);
    };

    const handleColorClick = (event: React.MouseEvent<HTMLButtonElement>) => {
        setAnchorElColor(event.currentTarget);
    };

    const handleTableClick = (event: React.MouseEvent<HTMLButtonElement>) => {
        setAnchorElTable(event.currentTarget);
    };

    const handleCalloutClick = (event: React.MouseEvent<HTMLButtonElement>) => {
        setAnchorElCallout(event.currentTarget);
    };

    const handleHeadingClose = () => {
        setAnchorEl(null);
    };

    const handleColorClose = () => {
        setAnchorElColor(null);
    };

    const handleTableClose = () => {
        setAnchorElTable(null);
    };

    const handleCalloutClose = () => {
        setAnchorElCallout(null);
    };

    const setHeading = (level: any) => {
        if (level === 0) {
            editor?.chain().focus().setParagraph().run();
        } else {
            editor?.chain().focus().toggleHeading({ level }).run();
        }
        handleHeadingClose();
    };

    const toggleMarkdown = async () => {
        if (!editor) return;

        if (isMarkdownMode) {
            // Switching from Markdown to Formatted
            const htmlContent = parseMarkdownWithMath(markdownContent, { mode: 'tiptap' });
            editor.commands.setContent(htmlContent);
            lastMarkdownHtmlRef.current = null;
            setIsMarkdownMode(false);
        } else {
            // Switching from Formatted to Markdown
            const markdown = convertHtmlToMarkdownWithMath(editor.getHTML());
            lastMarkdownHtmlRef.current = content;
            setMarkdownContent(markdown);
            setIsMarkdownMode(true);
        }
    };

    // Function to extract Supabase image URLs from HTML
    const getSupabaseImageUrls = (html: string) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const imgs = Array.from(doc.querySelectorAll('img'));
        return imgs
            .map(img => img.src)
            .filter(src => src.includes('supabase.co/storage/v1/object/public/'));
    };

    const previousImages = useRef<string[]>([]);

    useEffect(() => {
        if (editor) {
            const currentImages = getSupabaseImageUrls(editor.getHTML());
            
            // Initial load: just store the current images
            if (previousImages.current.length === 0 && content) {
                previousImages.current = currentImages;
                return;
            }

            // Find images that were in previousImages but NOT in currentImages
            const removedImages = previousImages.current.filter(url => !currentImages.includes(url));
            
            if (removedImages.length > 0) {
                removedImages.forEach(url => {
                    console.log("Deleting orphaned image from storage:", url);
                    deleteFile(url);
                });
            }

            previousImages.current = currentImages;
        }
    }, [content, editor]);

    useEffect(() => {
        if (editor && !isMarkdownMode && normalizedContent !== editor.getHTML()) {
            editor.commands.setContent(normalizedContent);
        }
        if (isMarkdownMode && content !== lastMarkdownHtmlRef.current) {
            lastMarkdownHtmlRef.current = content;
            setMarkdownContent(convertHtmlToMarkdownWithMath(content));
        }
    }, [content, normalizedContent, editor, isMarkdownMode]);

    // Listen for custom event from ResizableImageNode
    useEffect(() => {
        const handleOpenModal = (e: any) => {
            handleOpenPreview(e.detail.src);
        };
        document.addEventListener('open-image-modal', handleOpenModal);
        return () => document.removeEventListener('open-image-modal', handleOpenModal);
    }, [editor]);

    if (!editor) return null;


    const setLink = () => {
        const previousUrl = editor.getAttributes('link').href;
        const url = window.prompt('URL', previousUrl);

        if (url === null) return;
        if (url === '') {
            editor.chain().focus().extendMarkRange('link').unsetLink().run();
            return;
        }
        editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    };

    const textColors = [
        { label: 'Default', color: 'inherit' },
        { label: 'Gray', color: '#64748b' },
        { label: 'Red', color: '#ef4444' },
        { label: 'Blue', color: '#3b82f6' },
        { label: 'Green', color: '#22c55e' },
        { label: 'Purple', color: '#a855f7' },
        { label: 'Orange', color: '#f97316' },
    ];

    const highlightColors = [
        { label: 'None', color: 'transparent' },
        { label: 'Yellow', color: '#fef08a' },
        { label: 'Green', color: '#bbf7d0' },
        { label: 'Blue', color: '#bfdbfe' },
        { label: 'Red', color: '#fecaca' },
        { label: 'Purple', color: '#e9d5ff' },
    ];

    return (
        <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column' }}>
            {editable && (
                <Paper
                    ref={toolbarRef}
                    className="no-print"
                    elevation={0}
                    sx={{
                        display: 'flex',
                        flexDirection: 'column',
                        backgroundColor: 'background.paper',
                        borderRadius: 0,
                        border: 'none',
                        position: 'sticky',
                        top: 0,
                        left: 0,
                        right: 0,
                        zIndex: 100,
                        mb: 0,
                    }}
                >
                    <Box
                        sx={{
                            p: { xs: 0.5, sm: 1 },
                            display: 'flex',
                            flexWrap: 'nowrap',
                            overflowX: 'auto',
                            '&::-webkit-scrollbar': { display: 'none' },
                            msOverflowStyle: 'none',
                            scrollbarWidth: 'none',
                            gap: 0.5,
                            alignItems: 'center',
                        }}
                    >
                    <ButtonGroup variant="text" size="small">
                        <Tooltip title="Text Style">
                            <IconButton
                                onClick={handleHeadingClick}
                                color={editor.isActive('heading') ? 'primary' : 'default'}
                            >
                                <Type size={iconSize} />
                                <ChevronDown size={14} />
                            </IconButton>
                        </Tooltip>
                        <Menu
                            anchorEl={anchorEl}
                            open={Boolean(anchorEl)}
                            onClose={handleHeadingClose}
                        >
                            <MenuItem onClick={() => setHeading(0)} selected={editor.isActive('paragraph')}>
                                <Type size={18} style={{ marginRight: 8 }} /> Paragraph
                            </MenuItem>
                            <Divider />
                            <MenuItem onClick={() => setHeading(1)} selected={editor.isActive('heading', { level: 1 })}>
                                <Heading1 size={18} style={{ marginRight: 8 }} /> Heading 1
                            </MenuItem>
                            <MenuItem onClick={() => setHeading(2)} selected={editor.isActive('heading', { level: 2 })}>
                                <Heading2 size={18} style={{ marginRight: 8 }} /> Heading 2
                            </MenuItem>
                            <MenuItem onClick={() => setHeading(3)} selected={editor.isActive('heading', { level: 3 })}>
                                <Heading3 size={18} style={{ marginRight: 8 }} /> Heading 3
                            </MenuItem>
                            <MenuItem onClick={() => setHeading(4)} selected={editor.isActive('heading', { level: 4 })}>
                                <Heading4 size={18} style={{ marginRight: 8 }} /> Heading 4
                            </MenuItem>
                            <MenuItem onClick={() => setHeading(5)} selected={editor.isActive('heading', { level: 5 })}>
                                <Heading5 size={18} style={{ marginRight: 8 }} /> Heading 5
                            </MenuItem>
                            <MenuItem onClick={() => setHeading(6)} selected={editor.isActive('heading', { level: 6 })}>
                                <Heading6 size={18} style={{ marginRight: 8 }} /> Heading 6
                            </MenuItem>
                        </Menu>
                    </ButtonGroup>

                    <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />

                    {isCompact ? (
                        <>
                            <ButtonGroup variant="text" size="small">
                                <Tooltip title="Formatting">
                                    <IconButton onClick={handleFormatClick} color={editor.isActive('bold') || editor.isActive('italic') || editor.isActive('underline') || editor.isActive('strike') ? 'primary' : 'default'}>
                                        <Bold size={iconSize} />
                                        <ChevronDown size={14} />
                                    </IconButton>
                                </Tooltip>
                                <Menu anchorEl={anchorElFormat} open={Boolean(anchorElFormat)} onClose={handleFormatClose}>
                                    <MenuItem onClick={() => { editor.chain().focus().toggleBold().run(); handleFormatClose(); }} selected={editor.isActive('bold')}>
                                        <Bold size={18} style={{ marginRight: 8 }} /> Bold
                                    </MenuItem>
                                    <MenuItem onClick={() => { editor.chain().focus().toggleItalic().run(); handleFormatClose(); }} selected={editor.isActive('italic')}>
                                        <Italic size={18} style={{ marginRight: 8 }} /> Italic
                                    </MenuItem>
                                    <MenuItem onClick={() => { editor.chain().focus().toggleUnderline().run(); handleFormatClose(); }} selected={editor.isActive('underline')}>
                                        <UnderlineIcon size={18} style={{ marginRight: 8 }} /> Underline
                                    </MenuItem>
                                    <MenuItem onClick={() => { editor.chain().focus().toggleStrike().run(); handleFormatClose(); }} selected={editor.isActive('strike')}>
                                        <Strikethrough size={18} style={{ marginRight: 8 }} /> Strikethrough
                                    </MenuItem>
                                    <Divider />
                                    <MenuItem onClick={() => { editor.chain().focus().unsetAllMarks().clearNodes().run(); handleFormatClose(); }}>
                                        <RemoveFormatting size={18} style={{ marginRight: 8 }} /> Clear Formatting
                                    </MenuItem>
                                </Menu>
                            </ButtonGroup>

                            <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />

                            <ButtonGroup variant="text" size="small">
                                <Tooltip title="Lists">
                                    <IconButton onClick={handleListClick} color={editor.isActive('bulletList') || editor.isActive('orderedList') || editor.isActive('taskList') ? 'primary' : 'default'}>
                                        <List size={iconSize} />
                                        <ChevronDown size={14} />
                                    </IconButton>
                                </Tooltip>
                                <Menu anchorEl={anchorElList} open={Boolean(anchorElList)} onClose={handleListClose}>
                                    <MenuItem onClick={() => { editor.chain().focus().toggleBulletList().run(); handleListClose(); }} selected={editor.isActive('bulletList')}>
                                        <List size={18} style={{ marginRight: 8 }} /> Bullet List
                                    </MenuItem>
                                    <MenuItem onClick={() => { editor.chain().focus().toggleOrderedList().run(); handleListClose(); }} selected={editor.isActive('orderedList')}>
                                        <ListOrdered size={18} style={{ marginRight: 8 }} /> Ordered List
                                    </MenuItem>
                                    <MenuItem onClick={() => { editor.chain().focus().toggleTaskList().run(); handleListClose(); }} selected={editor.isActive('taskList')}>
                                        <ListTodo size={18} style={{ marginRight: 8 }} /> Checklist
                                    </MenuItem>
                                </Menu>
                                <Tooltip title="Code Block">
                                    <IconButton onClick={() => editor.chain().focus().toggleCodeBlock().run()} color={editor.isActive('codeBlock') ? 'primary' : 'default'}>
                                        <Code size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                            </ButtonGroup>
                        </>
                    ) : (
                        <>
                            <ButtonGroup variant="text" size="small">
                                <Tooltip title="Bold">
                                    <IconButton
                                        onClick={() => editor.chain().focus().toggleBold().run()}
                                        color={editor.isActive('bold') ? 'primary' : 'default'}
                                    >
                                        <Bold size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                                <Tooltip title="Italic">
                                    <IconButton
                                        onClick={() => editor.chain().focus().toggleItalic().run()}
                                        color={editor.isActive('italic') ? 'primary' : 'default'}
                                    >
                                        <Italic size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                                <Tooltip title="Underline">
                                    <IconButton
                                        onClick={() => editor.chain().focus().toggleUnderline().run()}
                                        color={editor.isActive('underline') ? 'primary' : 'default'}
                                    >
                                        <UnderlineIcon size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                                <Tooltip title="Strikethrough">
                                    <IconButton
                                        onClick={() => editor.chain().focus().toggleStrike().run()}
                                        color={editor.isActive('strike') ? 'primary' : 'default'}
                                    >
                                        <Strikethrough size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                                <Tooltip title="Clear Formatting">
                                    <IconButton
                                        onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
                                    >
                                        <RemoveFormatting size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                            </ButtonGroup>

                            <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />

                            <ButtonGroup variant="text" size="small">
                                <Tooltip title="Bullet List">
                                    <IconButton
                                        onClick={() => editor.chain().focus().toggleBulletList().run()}
                                        color={editor.isActive('bulletList') ? 'primary' : 'default'}
                                    >
                                        <List size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                                <Tooltip title="Ordered List">
                                    <IconButton
                                        onClick={() => editor.chain().focus().toggleOrderedList().run()}
                                        color={editor.isActive('orderedList') ? 'primary' : 'default'}
                                    >
                                        <ListOrdered size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                                <Tooltip title="Checklist">
                                    <IconButton
                                        onClick={() => editor.chain().focus().toggleTaskList().run()}
                                        color={editor.isActive('taskList') ? 'primary' : 'default'}
                                    >
                                        <ListTodo size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                            </ButtonGroup>
                        </>
                    )}

                    {!isCompact && (
                        <>
                            <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />

                            <ButtonGroup variant="text" size="small">
                                <Tooltip title="Text Color & Highlight">
                                    <IconButton onClick={handleColorClick}>
                                        <Palette size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                            </ButtonGroup>

                            <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />

                            <ButtonGroup variant="text" size="small">
                                <Tooltip title="Table">
                                    <IconButton
                                        onClick={handleTableClick}
                                        color={editor.isActive('table') ? 'primary' : 'default'}
                                    >
                                        <TableIcon size={iconSize} />
                                        <ChevronDown size={14} />
                                    </IconButton>
                                </Tooltip>

                                <Tooltip title="Callout">
                                    <IconButton onClick={handleCalloutClick} color={editor.isActive('callout') ? 'primary' : 'default'}>
                                        <Info size={iconSize} />
                                        <ChevronDown size={14} />
                                    </IconButton>
                                </Tooltip>
                            </ButtonGroup>

                            <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />

                            <ButtonGroup variant="text" size="small">
                                <Tooltip title="Code Block">
                                    <IconButton
                                        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
                                        color={editor.isActive('codeBlock') ? 'primary' : 'default'}
                                    >
                                        <Code size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                                <Tooltip title="Quote">
                                    <IconButton
                                        onClick={() => editor.chain().focus().toggleBlockquote().run()}
                                        color={editor.isActive('blockquote') ? 'primary' : 'default'}
                                    >
                                        <QuoteIcon size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                                <Tooltip title="Divider">
                                    <IconButton onClick={() => editor.chain().focus().setHorizontalRule().run()}>
                                        <Minus size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                            </ButtonGroup>

                            <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />

                            <ButtonGroup variant="text" size="small">
                                <Tooltip title="Link">
                                    <IconButton
                                        onClick={setLink}
                                        color={editor.isActive('link') ? 'primary' : 'default'}
                                    >
                                        <LinkIcon size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                            </ButtonGroup>
                        </>
                    )}

                    <Box sx={{ flexGrow: 1 }} />

                    <ButtonGroup variant="text" size="small">
                        <IconButton onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}>
                            <Undo size={iconSize} />
                        </IconButton>
                        <IconButton onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}>
                            <Redo size={iconSize} />
                        </IconButton>
                    </ButtonGroup>

                    <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />

                    <ButtonGroup variant="text" size="small">
                        <Tooltip title={isMarkdownMode ? "Formatted View" : "Markdown Source"}>
                            <IconButton onClick={toggleMarkdown} color={isMarkdownMode ? 'secondary' : 'default'}>
                                {isMarkdownMode ? <FileText size={iconSize} /> : <FileCode size={iconSize} />}
                            </IconButton>
                        </Tooltip>
                    </ButtonGroup>
                    
                    {isCompact && (
                        <IconButton
                            onClick={() => setShowSecondLayer(!showSecondLayer)}
                            color={showSecondLayer ? 'primary' : 'default'}
                            size="small"
                            sx={{ ml: 0.5 }}
                        >
                            <MoreHorizontal size={iconSize} />
                        </IconButton>
                    )}
                    </Box>

                    {isCompact && showSecondLayer && (
                        <Box
                            sx={{
                                display: 'flex',
                                flexWrap: 'nowrap',
                                overflowX: 'auto',
                                '&::-webkit-scrollbar': { display: 'none' },
                                msOverflowStyle: 'none',
                                scrollbarWidth: 'none',
                                gap: 0.5,
                                p: { xs: 0.5, sm: 1 },
                                pt: 0,
                                alignItems: 'center',
                                borderTop: '1px solid',
                                borderColor: 'divider',
                            }}
                        >
                            <ButtonGroup variant="text" size="small">
                                <Tooltip title="Text Color & Highlight">
                                    <IconButton onClick={handleColorClick}>
                                        <Palette size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                            </ButtonGroup>

                            <Divider orientation="vertical" flexItem sx={{ mx: 0.5, height: 24, alignSelf: 'center' }} />

                            <ButtonGroup variant="text" size="small">
                                <Tooltip title="Table">
                                    <IconButton
                                        onClick={handleTableClick}
                                        color={editor.isActive('table') ? 'primary' : 'default'}
                                    >
                                        <TableIcon size={iconSize} />
                                        <ChevronDown size={14} />
                                    </IconButton>
                                </Tooltip>
                                <Tooltip title="Callout">
                                    <IconButton onClick={handleCalloutClick} color={editor.isActive('callout') ? 'primary' : 'default'}>
                                        <Info size={iconSize} />
                                        <ChevronDown size={14} />
                                    </IconButton>
                                </Tooltip>
                            </ButtonGroup>

                            <Divider orientation="vertical" flexItem sx={{ mx: 0.5, height: 24, alignSelf: 'center' }} />

                            <ButtonGroup variant="text" size="small">
                                <Tooltip title="Quote">
                                    <IconButton onClick={() => editor.chain().focus().toggleBlockquote().run()} color={editor.isActive('blockquote') ? 'primary' : 'default'}>
                                        <QuoteIcon size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                                <Tooltip title="Divider">
                                    <IconButton onClick={() => editor.chain().focus().setHorizontalRule().run()}>
                                        <Minus size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                            </ButtonGroup>

                            <Divider orientation="vertical" flexItem sx={{ mx: 0.5, height: 24, alignSelf: 'center' }} />

                            <ButtonGroup variant="text" size="small">
                                <Tooltip title="Link">
                                    <IconButton onClick={setLink} color={editor.isActive('link') ? 'primary' : 'default'}>
                                        <LinkIcon size={iconSize} />
                                    </IconButton>
                                </Tooltip>
                            </ButtonGroup>
                        </Box>
                    )}

                    {/* Shared Menus (rendered regardless of view mode) */}
                    <Menu
                        anchorEl={anchorElColor}
                        open={Boolean(anchorElColor)}
                        onClose={handleColorClose}
                        PaperProps={{ sx: { p: 1, minWidth: 200 } }}
                    >
                        <Typography variant="caption" sx={{ px: 2, py: 1, display: 'block', fontWeight: 'bold' }}>Text Color</Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, px: 2, mb: 1 }}>
                            {textColors.map((c) => (
                                <IconButton
                                    key={c.label}
                                    size="small"
                                    onClick={() => {
                                        if (c.color === 'inherit') editor.chain().focus().unsetColor().run();
                                        else editor.chain().focus().setColor(c.color).run();
                                        handleColorClose();
                                    }}
                                    sx={{ 
                                        bgcolor: c.color === 'inherit' ? 'transparent' : c.color,
                                        border: '1px solid',
                                        borderColor: 'divider',
                                        width: 24, height: 24,
                                        '&:hover': { bgcolor: c.color === 'inherit' ? 'action.hover' : c.color, opacity: 0.8 }
                                    }}
                                >
                                    {c.color === 'inherit' && <X size={14} />}
                                </IconButton>
                            ))}
                        </Box>
                        <Divider />
                        <Typography variant="caption" sx={{ px: 2, py: 1, display: 'block', fontWeight: 'bold' }}>Highlight</Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, px: 2 }}>
                            {highlightColors.map((c) => (
                                <IconButton
                                    key={c.label}
                                    size="small"
                                    onClick={() => {
                                        if (c.color === 'transparent') editor.chain().focus().unsetHighlight().run();
                                        else editor.chain().focus().setHighlight({ color: c.color }).run();
                                        handleColorClose();
                                    }}
                                    sx={{ 
                                        bgcolor: c.color === 'transparent' ? 'transparent' : c.color,
                                        border: '1px solid',
                                        borderColor: 'divider',
                                        width: 24, height: 24,
                                        '&:hover': { bgcolor: c.color === 'transparent' ? 'action.hover' : c.color, opacity: 0.8 }
                                    }}
                                >
                                    {c.color === 'transparent' && <X size={14} />}
                                </IconButton>
                            ))}
                        </Box>
                    </Menu>

                    <Menu
                        anchorEl={anchorElTable}
                        open={Boolean(anchorElTable)}
                        onClose={handleTableClose}
                    >
                        <MenuItem onClick={() => { editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); handleTableClose(); }}>
                            Insert Table (3x3)
                        </MenuItem>
                        <Divider />
                        <MenuItem onClick={() => { editor.chain().focus().addColumnBefore().run(); handleTableClose(); }} disabled={!editor.isActive('table')}>Add Column Before</MenuItem>
                        <MenuItem onClick={() => { editor.chain().focus().addColumnAfter().run(); handleTableClose(); }} disabled={!editor.isActive('table')}>Add Column After</MenuItem>
                        <MenuItem onClick={() => { editor.chain().focus().deleteColumn().run(); handleTableClose(); }} disabled={!editor.isActive('table')}>Delete Column</MenuItem>
                        <Divider />
                        <MenuItem onClick={() => { editor.chain().focus().addRowBefore().run(); handleTableClose(); }} disabled={!editor.isActive('table')}>Add Row Before</MenuItem>
                        <MenuItem onClick={() => { editor.chain().focus().addRowAfter().run(); handleTableClose(); }} disabled={!editor.isActive('table')}>Add Row After</MenuItem>
                        <MenuItem onClick={() => { editor.chain().focus().deleteRow().run(); handleTableClose(); }} disabled={!editor.isActive('table')}>Delete Row</MenuItem>
                        <Divider />
                        <MenuItem onClick={() => { editor.chain().focus().deleteTable().run(); handleTableClose(); }} disabled={!editor.isActive('table')} sx={{ color: 'error.main' }}>Delete Table</MenuItem>
                    </Menu>

                    <Menu
                        anchorEl={anchorElCallout}
                        open={Boolean(anchorElCallout)}
                        onClose={handleCalloutClose}
                    >
                        <MenuItem onClick={() => { editor.chain().focus().toggleCallout({ type: 'info' }).run(); handleCalloutClose(); }}>
                            <Info size={18} style={{ marginRight: 8, color: '#3b82f6' }} /> Info Callout
                        </MenuItem>
                        <MenuItem onClick={() => { editor.chain().focus().toggleCallout({ type: 'warning' }).run(); handleCalloutClose(); }}>
                            <AlertTriangle size={18} style={{ marginRight: 8, color: '#f59e0b' }} /> Warning Callout
                        </MenuItem>
                        <MenuItem onClick={() => { editor.chain().focus().toggleCallout({ type: 'success' }).run(); handleCalloutClose(); }}>
                            <CheckCircle size={18} style={{ marginRight: 8, color: '#10b981' }} /> Success Callout
                        </MenuItem>
                        <MenuItem onClick={() => { editor.chain().focus().toggleCallout({ type: 'error' }).run(); handleCalloutClose(); }}>
                            <AlertCircle size={18} style={{ marginRight: 8, color: '#ef4444' }} /> Error Callout
                        </MenuItem>
                    </Menu>

                    {/* Floating AI Agent Icon Button - stuck to top right of note area */}
                    {onOpenAiAgent && !isAiAgentOpen && (
                        <Box
                            sx={{
                                position: 'absolute',
                                top: 'calc(100% + 14px)',
                                right: { xs: 10, sm: 20 },
                                zIndex: 90,
                                pointerEvents: 'none',
                            }}
                        >
                            <Tooltip title="Ask AI Copilot" placement="left">
                                <IconButton
                                    onClick={onOpenAiAgent}
                                    aria-label="Open AI Copilot"
                                    sx={{
                                        pointerEvents: 'auto',
                                        width: { xs: 36, sm: 40 },
                                        height: { xs: 36, sm: 40 },
                                        backgroundColor: theme.palette.mode === 'dark' ? '#1e293b' : '#ffffff',
                                        color: 'primary.main',
                                        border: '1px solid',
                                        borderColor: theme.palette.mode === 'dark' ? 'rgba(14, 165, 233, 0.4)' : 'rgba(14, 165, 233, 0.3)',
                                        boxShadow: theme.palette.mode === 'dark'
                                            ? '0 4px 14px rgba(0, 0, 0, 0.4), 0 0 10px rgba(14, 165, 233, 0.2)'
                                            : '0 4px 12px rgba(14, 165, 233, 0.15)',
                                        '&:hover': {
                                            backgroundColor: theme.palette.mode === 'dark' ? 'rgba(14, 165, 233, 0.18)' : 'rgba(14, 165, 233, 0.08)',
                                            borderColor: 'primary.main',
                                            transform: 'scale(1.08)',
                                            boxShadow: '0 6px 18px rgba(14, 165, 233, 0.35)',
                                        },
                                        transition: 'all 0.2s cubic-bezier(0.32, 0.72, 0, 1)',
                                        overflow: 'visible',
                                    }}
                                >
                                    <Sparkles size={isMobile ? 18 : 20} />
                                    <Box
                                        sx={{
                                            position: 'absolute',
                                            top: -3,
                                            left: -3,
                                            width: 11,
                                            height: 11,
                                            borderRadius: '50%',
                                            bgcolor: '#10b981',
                                            boxShadow: '0 0 8px #10b981',
                                            border: '2px solid',
                                            borderColor: theme.palette.mode === 'dark' ? '#1e293b' : '#ffffff',
                                        }}
                                    />
                                </IconButton>
                            </Tooltip>
                        </Box>
                    )}
                </Paper>
            )}

            {!editable && onOpenAiAgent && !isAiAgentOpen && (
                <Box
                    sx={{
                        position: 'sticky',
                        top: 14,
                        display: 'flex',
                        justifyContent: 'flex-end',
                        pr: { xs: 1.25, sm: 2.5 },
                        zIndex: 90,
                        height: 0,
                        pointerEvents: 'none',
                    }}
                >
                    <Tooltip title="Ask AI Copilot" placement="left">
                        <IconButton
                            onClick={onOpenAiAgent}
                            aria-label="Open AI Copilot"
                            sx={{
                                pointerEvents: 'auto',
                                width: { xs: 36, sm: 40 },
                                height: { xs: 36, sm: 40 },
                                backgroundColor: theme.palette.mode === 'dark' ? '#1e293b' : '#ffffff',
                                color: 'primary.main',
                                border: '1px solid',
                                borderColor: theme.palette.mode === 'dark' ? 'rgba(14, 165, 233, 0.4)' : 'rgba(14, 165, 233, 0.3)',
                                boxShadow: theme.palette.mode === 'dark'
                                    ? '0 4px 14px rgba(0, 0, 0, 0.4), 0 0 10px rgba(14, 165, 233, 0.2)'
                                    : '0 4px 12px rgba(14, 165, 233, 0.15)',
                                '&:hover': {
                                    backgroundColor: theme.palette.mode === 'dark' ? 'rgba(14, 165, 233, 0.18)' : 'rgba(14, 165, 233, 0.08)',
                                    borderColor: 'primary.main',
                                    transform: 'scale(1.08)',
                                    boxShadow: '0 6px 18px rgba(14, 165, 233, 0.35)',
                                },
                                transition: 'all 0.2s cubic-bezier(0.32, 0.72, 0, 1)',
                                overflow: 'visible',
                            }}
                        >
                            <Sparkles size={isMobile ? 18 : 20} />
                            <Box
                                sx={{
                                    position: 'absolute',
                                    top: -3,
                                    left: -3,
                                    width: 11,
                                    height: 11,
                                    borderRadius: '50%',
                                    bgcolor: '#10b981',
                                    boxShadow: '0 0 8px #10b981',
                                    border: '2px solid',
                                    borderColor: theme.palette.mode === 'dark' ? '#1e293b' : '#ffffff',
                                }}
                            />
                        </IconButton>
                    </Tooltip>
                </Box>
            )}

            {isMarkdownMode ? (
                <Box sx={{ p: { xs: 1.5, sm: 3 }, flexGrow: 1 }}>
                    <TextField
                        fullWidth
                        multiline
                        minRows={10}
                        variant="outlined"
                        value={markdownContent}
                        onChange={(e) => {
                            const newMarkdown = e.target.value;
                            const html = parseMarkdownWithMath(newMarkdown, { mode: 'tiptap' });
                            lastMarkdownHtmlRef.current = html;
                            setMarkdownContent(newMarkdown);
                            onChange(html);
                        }}
                        placeholder="Type your markdown here..."
                        sx={{
                            '& .MuiOutlinedInput-root': {
                                fontFamily: '"JetBrains Mono", "Fira Code", monospace',
                                fontSize: '0.95rem',
                                lineHeight: 1.6,
                                backgroundColor: 'background.paper',
                                '& fieldset': { borderColor: 'divider' },
                                '&:hover fieldset': { borderColor: 'primary.main' },
                                '&.Mui-focused fieldset': { borderColor: 'primary.main' },
                            },
                        }}
                    />
                </Box>
            ) : (
                <Box
                    onMouseMove={(e) => {
                        if (!editor || isMarkdownMode) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pos = editor.view.posAtCoords({ left: e.clientX, top: e.clientY });
                        if (pos) {
                            let nodePos = pos.pos;
                            let node = editor.state.doc.nodeAt(nodePos);
                            
                            // Find the closest block node that we are actually hovering over
                            const $pos = editor.state.doc.resolve(nodePos);
                            // We want to find the innermost block node that can accept markers
                            let targetDepth = $pos.depth;
                            while (targetDepth > 0) {
                                const tempNode = $pos.node(targetDepth);
                                if (tempNode && tempNode.isBlock) {
                                    node = tempNode;
                                    nodePos = $pos.before(targetDepth);
                                    break;
                                }
                                targetDepth--;
                            }

                            if (node && node.isBlock) {
                                const dom = editor.view.nodeDOM(nodePos) as HTMLElement;
                                if (dom && dom.nodeType === 1) { 
                                    const domRect = dom.getBoundingClientRect();
                                    setHoveredNode({ 
                                        top: domRect.top - rect.top, 
                                        pos: nodePos, 
                                        height: domRect.height
                                    });
                                    return;
                                }
                            }
                        }
                        setHoveredNode(null);
                    }}
                    onMouseLeave={() => setHoveredNode(null)}
                    sx={{
                        position: 'relative',
                        flexGrow: 1,
                        px: { xs: 1, sm: 3 },
                        pb: { xs: 1, sm: 4 },
                        pt: 1,
                        '& .tiptap': {
                        outline: 'none',
                        minHeight: '200px',
                        fontSize: '1rem',
                        lineHeight: 1.6,
                        color: 'text.primary',
                        wordBreak: 'break-word',
                        overflowWrap: 'anywhere',
                        '& p': { margin: '0.5rem 0' },
                        '& pre': {
                            backgroundColor: '#050a14', // Ultra dark navy
                            color: '#f8fafc', // Off-white
                            padding: '1.25rem',
                            borderRadius: '8px',
                            fontFamily: '"JetBrains Mono", "Fira Code", monospace',
                            overflowX: 'auto',
                            border: '1px solid',
                            borderColor: 'rgba(255, 255, 255, 0.05)',
                            boxShadow: 'inset 0 2px 4px 0 rgba(0, 0, 0, 0.2)',
                            margin: '1.5rem 0',
                        },
                        '& code': {
                            backgroundColor: theme.palette.mode === 'dark' ? 'rgba(0, 0, 0, 0.3)' : 'rgba(0, 0, 0, 0.05)',
                            color: 'primary.darker',
                            padding: '0.2rem 0.4rem',
                            borderRadius: '4px',
                            fontSize: '0.9em',
                            fontWeight: 500,
                        },
                        '& pre code': {
                            backgroundColor: 'transparent',
                            padding: 0,
                            color: 'inherit',
                        },
                        '& .code-block-enhanced': {
                            position: 'relative',
                            '& pre': {
                                margin: '1.5rem 0',
                            }
                        },
                        '& .resizable-image-wrapper': {
                            display: 'inline-block',
                            margin: '0.25rem',
                            maxWidth: '100%',
                            verticalAlign: 'top',
                        },
                        '& img': {
                            maxWidth: '100%',
                            height: 'auto',
                            borderRadius: '4px',
                            display: 'inline-block',
                            verticalAlign: 'bottom'
                        },
                        '& a': {
                            color: 'primary.main',
                            textDecoration: 'underline',
                            cursor: 'pointer',
                        },
                        '& blockquote': {
                            borderLeft: '4px solid',
                            borderColor: 'divider',
                            padding: '0.5rem 1rem',
                            backgroundColor: theme.palette.mode === 'dark' ? 'rgba(0, 0, 0, 0.3)' : 'rgba(0, 0, 0, 0.05)',
                            fontStyle: 'italic',
                            margin: '1rem 0',
                            color: 'text.primary',
                        },
                        '& hr': {
                            border: 'none',
                            borderTop: '1px solid',
                            borderColor: theme.palette.mode === 'dark' ? '#ffffff' : '#000000',
                            margin: '1.5rem 0',
                            opacity: theme.palette.mode === 'dark' ? 0.8 : 0.6,
                        },
                        // Table Styles
                        '& table': {
                            borderCollapse: 'collapse',
                            tableLayout: 'fixed',
                            width: '100%',
                            margin: '1.5rem 0',
                            overflow: 'hidden',
                            borderRadius: '8px',
                            border: '1px solid',
                            borderColor: 'divider',
                            '& td, & th': {
                                minWidth: '1em',
                                border: '1px solid',
                                borderColor: 'divider',
                                padding: '12px 14px',
                                verticalAlign: 'top',
                                boxSizing: 'border-box',
                                position: 'relative',
                                '& > *': {
                                    margin: 0,
                                },
                            },
                            '& th': {
                                fontWeight: 'bold',
                                textAlign: 'left',
                                backgroundColor: 'action.hover',
                            },
                        },
                         // Callout Styles
                        '& .callout': {
                            padding: '1.25rem',
                            margin: '1.5rem 0',
                            borderRadius: 0,
                            border: '1px solid',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.5rem',
                            '&.callout-info': {
                                backgroundColor: theme.palette.mode === 'dark' ? 'rgba(59, 130, 246, 0.1)' : '#eff6ff',
                                borderColor: 'rgba(59, 130, 246, 0.3)',
                                borderLeftWidth: '5px',
                                borderLeftColor: '#3b82f6',
                            },
                            '&.callout-warning': {
                                backgroundColor: theme.palette.mode === 'dark' ? 'rgba(245, 158, 11, 0.1)' : '#fffbeb',
                                borderColor: 'rgba(245, 158, 11, 0.3)',
                                borderLeftWidth: '5px',
                                borderLeftColor: '#f59e0b',
                            },
                            '&.callout-success': {
                                backgroundColor: theme.palette.mode === 'dark' ? 'rgba(16, 185, 129, 0.1)' : '#f0fdf4',
                                borderColor: 'rgba(16, 185, 129, 0.3)',
                                borderLeftWidth: '5px',
                                borderLeftColor: '#10b981',
                            },
                            '&.callout-error': {
                                backgroundColor: theme.palette.mode === 'dark' ? 'rgba(239, 68, 68, 0.1)' : '#fef2f2',
                                borderColor: 'rgba(239, 68, 68, 0.3)',
                                borderLeftWidth: '5px',
                                borderLeftColor: '#ef4444',
                            },
                        }
                    },
                    '& .marked-block': {
                        position: 'relative',
                    },
                    '& .marked-block::before': {
                        content: '""',
                        position: 'absolute',
                        left: '-24px',
                        top: '4px',
                        width: '16px',
                        height: '16px',
                        backgroundColor: '#ef4444',
                        WebkitMaskImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='black' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z'/%3E%3C/svg%3E")`,
                        WebkitMaskRepeat: 'no-repeat',
                        WebkitMaskSize: 'contain',
                        maskImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='black' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z'/%3E%3C/svg%3E")`,
                        maskRepeat: 'no-repeat',
                        maskSize: 'contain',
                    }
                }}
                onDoubleClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.tagName === 'IMG') {
                        handleOpenPreview((target as HTMLImageElement).src, target);
                    }
                }}
            >
                <EditorContent editor={editor} />
                {isRecording && (
                    <Box sx={{
                        position: 'absolute',
                        bottom: { xs: 80, sm: 16 },
                        left: { xs: 16, sm: 16 },
                        maxWidth: { xs: 'calc(100% - 90px)', sm: '60%' },
                        bgcolor: 'background.paper',
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 2,
                        px: 2,
                        py: 1,
                        boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        zIndex: 10,
                    }}>
                        <Mic size={16} color={theme.palette.error.main} style={{ flexShrink: 0 }} />
                        <Typography 
                            variant="body2" 
                            color={interimTranscript ? 'text.primary' : 'text.secondary'}
                            sx={{ 
                                fontStyle: interimTranscript ? 'normal' : 'italic',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                            }}
                        >
                            {interimTranscript || <span>Listening<span style={{ display: 'inline-block', animation: 'typing 1.5s infinite', width: '20px', textAlign: 'left' }} className="typing-dots" /></span>}
                        </Typography>
                        <style>
                            {`
                            @keyframes typing {
                                0% { content: ''; }
                                25% { content: '.'; }
                                50% { content: '..'; }
                                75% { content: '...'; }
                                100% { content: ''; }
                            }
                            .typing-dots::after {
                                content: '';
                                animation: typing 1.5s infinite;
                            }
                            `}
                        </style>
                    </Box>
                )}
                {hoveredNode && (
                    <IconButton 
                        size="small"
                        sx={{
                            position: 'absolute',
                            left: { xs: 4, sm: 8 },
                            top: hoveredNode.top,
                            zIndex: 10,
                            backgroundColor: 'background.paper',
                            opacity: 0.5,
                            '&:hover': { opacity: 1 }
                        }}
                        onClick={() => {
                            const node = editor.state.doc.nodeAt(hoveredNode.pos);
                            if (node) {
                                editor.chain().setNodeSelection(hoveredNode.pos).updateAttributes(node.type.name, { marked: !node.attrs.marked }).run();
                            }
                        }}
                    >
                        <GripVertical size={16} />
                    </IconButton>
                )}
            </Box>
            )}

            <Dialog
                open={Boolean(previewImage)}
                onClose={handleClosePreview}
                maxWidth="lg"
                disableRestoreFocus
                disableScrollLock
                PaperProps={{
                    sx: { backgroundColor: 'transparent', boxShadow: 'none', overflow: 'hidden' }
                }}
            >
                <DialogContent sx={{ p: 0, position: 'relative' }}>
                    <IconButton
                        onClick={handleClosePreview}
                        sx={{
                            position: 'absolute',
                            top: 8,
                            right: 8,
                            backgroundColor: 'rgba(0,0,0,0.5)',
                            color: 'white',
                            '&:hover': { backgroundColor: 'rgba(0,0,0,0.7)' }
                        }}
                    >
                        <X size={20} />
                    </IconButton>
                    {previewImage && (
                        <img
                            src={previewImage}
                            alt="Preview"
                            style={{
                                maxWidth: '100vw',
                                maxHeight: '90vh',
                                display: 'block',
                                width: 'auto',
                                height: 'auto',
                                borderRadius: '8px'
                            }}
                        />
                    )}
                </DialogContent>
            </Dialog>

            {(isEditorFocused || isRecording) && !isMarkdownMode && editable && (
                portalTarget ? createPortal(
                    <Tooltip title={isRecording ? "Stop Dictating" : "Voice to Text"} placement="left">
                        <Fab
                            className="no-print"
                            color={isRecording ? "error" : "primary"}
                            onClick={toggleRecording}
                            size={isMobile ? "small" : "medium"}
                            sx={{
                                boxShadow: '0 8px 16px rgba(0, 0, 0, 0.2)',
                                ...(isRecording && {
                                    animation: 'pulse 1.5s infinite',
                                    '@keyframes pulse': {
                                        '0%': { transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(239, 68, 68, 0.7)' },
                                        '70%': { transform: 'scale(1.05)', boxShadow: '0 0 0 10px rgba(239, 68, 68, 0)' },
                                        '100%': { transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(239, 68, 68, 0)' }
                                    }
                                }),
                                '&:hover': {
                                    transform: isRecording ? 'scale(1.05)' : 'scale(1.1)',
                                    transition: 'transform 0.2s'
                                }
                            }}
                        >
                            {isRecording ? <MicOff size={isMobile ? 20 : 24} color="white" /> : <Mic size={isMobile ? 20 : 24} color="white" />}
                        </Fab>
                    </Tooltip>,
                    portalTarget
                ) : (
                    <Tooltip title={isRecording ? "Stop Dictating" : "Voice to Text"} placement="left">
                        <Fab
                            className="no-print"
                            color={isRecording ? "error" : "primary"}
                            onClick={toggleRecording}
                            size={isMobile ? "small" : "medium"}
                            sx={{
                                position: 'fixed',
                                bottom: { xs: 85, sm: 105 },
                                right: { xs: 24, sm: 36 },
                                zIndex: 1100,
                                boxShadow: '0 8px 16px rgba(0, 0, 0, 0.2)',
                                ...(isRecording && {
                                    animation: 'pulse 1.5s infinite',
                                    '@keyframes pulse': {
                                        '0%': { transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(239, 68, 68, 0.7)' },
                                        '70%': { transform: 'scale(1.05)', boxShadow: '0 0 0 10px rgba(239, 68, 68, 0)' },
                                        '100%': { transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(239, 68, 68, 0)' }
                                    }
                                }),
                                '&:hover': {
                                    transform: isRecording ? 'scale(1.05)' : 'scale(1.1)',
                                    transition: 'transform 0.2s'
                                }
                            }}
                        >
                            {isRecording ? <MicOff size={isMobile ? 20 : 24} color="white" /> : <Mic size={isMobile ? 20 : 24} color="white" />}
                        </Fab>
                    </Tooltip>
                )
            )}
        </Box>
    );
};

export default NoteEditor;
