import React, { useRef, useState, useEffect } from 'react';
import { Editor } from '@monaco-editor/react';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { SplitButton } from 'primereact/splitbutton';
import { InputText } from 'primereact/inputtext';
import { TabView, TabPanel } from 'primereact/tabview';
import { nanoid } from 'nanoid';
import JsonView from 'react18-json-view';
import { ProgressSpinner } from 'primereact/progressspinner';

import 'react18-json-view/src/style.css';
// Bộ xem JSON có bảng màu riêng, không đọc biến của PrimeReact. Nạp thêm bản
// tối và để lớp `json-view--dark` quyết định (đặt theo chế độ đang dùng ngay
// dưới đây) — nếu không thì trên nền tối nó vẫn in chữ đen của bản sáng.
import 'react18-json-view/src/dark.css';

interface AdvancedQueryPanelProps {
    name: string;
    isOpen: boolean;
    onClose: () => void;
    onRun: (sql: string) => void;
    onCancel: () => void;
    fieldSuggestions: string[];
    result?: any | null; // Optional result type, can be defined more specifically
    loading?: boolean; // Optional loading state
    t?: (key: string) => string; // Optional translation function
    style?: React.CSSProperties;
}

const AdvancedQueryPanel: React.FC<AdvancedQueryPanelProps> = ({ name, isOpen, onClose, onRun, onCancel, fieldSuggestions, result = null, loading = false, t = (key) => key, style }) => {
    const editorRef = useRef<any>(null);
    const [tabs, setTabs] = useState<{ id: string; title: string; content: string }[]>([]);
    const [activeIndex, setActiveIndex] = useState(0);
    const [runningIndex, setRunningIndex] = useState<number | undefined>(undefined);
    const [changedRunning, setChangedRunning] = useState(false);
    const [renameDialogVisible, setRenameDialogVisible] = useState(false);
    const [renameValue, setRenameValue] = useState('');
    const [renameIndex, setRenameIndex] = useState<number | null>(null);

    const DEFAULT_SQL = `SELECT * FROM ${name};`;
    // Load tabs from localStorage or initialize default
    useEffect(() => {
        const stored = localStorage.getItem('advancedQueryTabs');
        if (stored) {
            setTabs(JSON.parse(stored));
        } else {
            setTabs([{ id: nanoid(), title: 'Query1', content: DEFAULT_SQL }]);
        }
    }, []);

    // Persist tabs to localStorage on change
    useEffect(() => {
        localStorage.setItem('advancedQueryTabs', JSON.stringify(tabs));
    }, [tabs]);

    useEffect(() => {
        if (result !== null) {
            setActiveIndex(tabs.length); // results tab is always at index = tabs.length
        } else {
            setRunningIndex(undefined);
            setChangedRunning(false);
        }
    }, [result, tabs.length]);

    const handleEditorMount = (editor: any, monaco: any) => {
        if (!editorRef.current) {
            monaco.languages.registerCompletionItemProvider('sql', {
                provideCompletionItems: () => ({
                    suggestions: fieldSuggestions.map((field) => ({
                        label: field,
                        kind: monaco.languages.CompletionItemKind.Field,
                        insertText: field
                    }))
                })
            });
        }
        editorRef.current = editor;
    };

    const handleContentChange = (value: string | undefined) => {
        const sql = value || '';
        setTabs((prev) => {
            const updated = [...prev];
            updated[activeIndex] = { ...updated[activeIndex], content: sql };
            return updated;
        });
    };

    const handleNewTab = () => {
        const newTitle = `Query${tabs.length + 1}`;
        setTabs((prev) => [...prev, { id: nanoid(), title: newTitle, content: DEFAULT_SQL }]);
        setActiveIndex(tabs.length);
    };

    const handleCloseTab = (index: number) => {
        setTabs((prevTabs) => prevTabs.filter((_, i) => i !== index));
    };

    const handleReset = () => {
        setTabs((prev) => {
            const resetTabs = [...prev];
            resetTabs[activeIndex] = { ...resetTabs[activeIndex], content: DEFAULT_SQL };
            return resetTabs;
        });
    };

    const handleSave = (ext = 'sql') => {
        const content = tabs[activeIndex]?.content || '';
        const name = `${tabs[activeIndex].title}.${ext}`;
        const blob = new Blob([content], { type: 'text/plain' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = name;
        link.click();
        URL.revokeObjectURL(link.href);
    };

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = () => {
                const content = reader.result as string;
                const title = file.name;
                setTabs((prev) => [...prev, { id: nanoid(), title, content }]);
                setActiveIndex(tabs.length);
            };
            reader.readAsText(file);
        }
    };

    // Rename dialog handlers
    const openRenameDialog = (i: number) => {
        setRenameIndex(i);
        setRenameValue(tabs[i].title);
        setRenameDialogVisible(true);
    };
    const confirmRename = () => {
        if (renameIndex !== null) setTabs((prev) => prev.map((t, i) => (i === renameIndex ? { ...t, title: renameValue } : t)));
        setRenameDialogVisible(false);
    };

    const getSql = () => tabs[activeIndex]?.content || '';
    const handleRunClick = () => {
        onRun(getSql());
        setRunningIndex(activeIndex);
    };

    if (!isOpen) return null;

    // Extend footer with a “Download JSON” option
    const jsonDownload = () => {
        const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${runningIndex ? tabs[runningIndex].title : 'query'}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const saveItems = [
        { label: `${t('Save as')} .sql`, command: () => handleSave('sql') },
        { label: `${t('Save as')} .txt`, command: () => handleSave('txt') }
    ];

    const onResultTab = result && activeIndex === tabs.length;

    const dialogFooter = (
        <div className="p-dialog-footer p-flex p-flex-wrap p-jc-end">
            <input type="file" id="queryFileInput" accept=".sql,.txt" style={{ display: 'none' }} onChange={handleFileUpload} />
            <Button label={t('New Tab')} icon="pi pi-plus" className="p-button-text" onClick={handleNewTab} />
            {!onResultTab && <Button label={t('Reset')} icon="pi pi-refresh" className="p-button-text" onClick={handleReset} />}
            {!onResultTab && <SplitButton label={t('Save')} icon="pi pi-save" className="p-button-text" model={saveItems} onClick={() => handleSave('sql')} />}
            <Button label={t('Upload')} icon="pi pi-upload" className="p-button-text" onClick={() => document.getElementById('queryFileInput')?.click()} />
            {onResultTab && <Button label={t('Download JSON')} icon="pi pi-download" className="p-button-text" onClick={jsonDownload} />}
            {!onResultTab && (!result || activeIndex !== runningIndex) ? (
                <Button label={t('Run')} icon="pi pi-play" className="p-button-primary" onClick={handleRunClick} />
            ) : (
                <Button
                    label={t('Cancel')}
                    icon="pi pi-times"
                    className="p-button-danger"
                    onClick={onCancel}
                />
            )}
        </div>
    );

    return (
        <>
            <Dialog
                header={t('Advanced Query')}
                visible={isOpen}
                className="p-d-flex p-flex-column"
                contentClassName="p-p-0 p-d-flex p-flex-column"
                style={{ width: '80vw', height: '80vh', ...style }}
                modal
                onHide={onClose}
                footer={dialogFooter}
                closable
                maximizable
            >
                <TabView
                    key={tabs.length}
                    activeIndex={activeIndex}
                    onTabChange={(e) => {
                        setActiveIndex(e.index);
                    }}
                    onTabClose={(e) => {
                        handleCloseTab(e.index);
                        if (e.index === runningIndex) {
                            onCancel();
                        }
                    }}
                    renderActiveOnly={false}
                    className="p-flex-1"
                >
                    {tabs.map((tab, idx) => (
                        <TabPanel
                            key={tab.id}
                            header={
                                <span title={t('Double-click to edit tab name')} onDoubleClick={() => openRenameDialog(idx)} style={{ cursor: 'pointer' }}>
                                    {idx === runningIndex && <i className="mr-1 pi pi-cog pi-spin" />}
                                    {tab.title}
                                    {changedRunning && idx === runningIndex && <span style={{ fontSize: '0.8em', fontStyle: 'italic', marginLeft: '0.5em', color: 'gray' }}>{'(Changed)'}</span>}
                                </span>
                            }
                            closable
                        >
                            <div className="p-flex-1 p-overflow-hidden">
                                <Editor
                                    height="42vh"
                                    theme="vs-dark"
                                    defaultLanguage="sql"
                                    language="sql"
                                    value={tab.content}
                                    onChange={(val) => {
                                        handleContentChange(val);
                                        idx === runningIndex && setChangedRunning(true);
                                    }}
                                    onMount={handleEditorMount}
                                    options={{ minimap: { enabled: false } }}
                                />
                            </div>
                        </TabPanel>
                    ))}
                    {/* Results panel */}
                    {result && (
                        <TabPanel header={t('Results')}>
                            {loading ? (
                                <div className="flex justify-center items-center" style={{ height: '40vh' }}>
                                    <ProgressSpinner />
                                </div>
                            ) : (
                                <div style={{ height: '42vh', overflow: 'auto', padding: '1rem', backgroundColor: 'var(--surface-ground)' }}>
                                    <JsonView src={result} enableClipboard collapsed={2} dark={typeof document !== 'undefined' && document.documentElement.querySelector('#theme-css')?.getAttribute('href')?.includes('-dark-')} displaySize={true} collapseStringMode="word" collapseStringsAfterLength={30} />
                                </div>
                            )}
                        </TabPanel>
                    )}
                </TabView>
            </Dialog>

            <Dialog
                header={t('Rename Tab')}
                visible={renameDialogVisible}
                onHide={() => setRenameDialogVisible(false)}
                modal
                footer={
                    <div className="p-dialog-footer">
                        <Button label={t('Cancel')} icon="pi pi-times" onClick={() => setRenameDialogVisible(false)} className="p-button-text" />
                        <Button label={t('Save')} icon="pi pi-check" onClick={confirmRename} />
                    </div>
                }
            >
                <div className="grid p-fluid">
                    <div className="col-12">
                        <label htmlFor="tabName">{t('Tab Name')}</label>
                        <InputText id="tabName" value={renameValue} onChange={(e) => setRenameValue(e.target.value)} />
                    </div>
                </div>
            </Dialog>
        </>
    );
};

export default AdvancedQueryPanel;
