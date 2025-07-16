import React, { useRef, useState, useEffect } from 'react';
import { Editor } from '@monaco-editor/react';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { TabView, TabPanel, TabPanelHeaderTemplateOptions } from 'primereact/tabview';
import { nanoid } from 'nanoid';

interface AdvancedQueryPanelProps {
    isOpen: boolean;
    onClose: () => void;
    onRun: (sql: string) => void;
    fieldSuggestions: string[];
}

const DEFAULT_SQL = '';

const AdvancedQueryPanel: React.FC<AdvancedQueryPanelProps> = ({ isOpen, onClose, onRun, fieldSuggestions }) => {
    const editorRef = useRef<any>(null);
    const [tabs, setTabs] = useState<{ id: string; title: string; content: string }[]>([]);
    const [activeIndex, setActiveIndex] = useState(0);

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

    const handleRenameTab = (index: number) => {
        const newName = prompt('Enter new tab name', tabs[index].title);
        if (newName) {
            setTabs((prev) => {
                const updated = [...prev];
                updated[index] = { ...updated[index], title: newName };
                return updated;
            });
        }
    };

    const getSql = () => tabs[activeIndex]?.content || '';
    const handleRunClick = () => onRun(getSql());

    if (!isOpen) return null;

    const dialogFooter = (
        <div className="p-dialog-footer p-flex p-flex-wrap p-jc-end">
            <input type="file" id="queryFileInput" accept=".sql,.txt" style={{ display: 'none' }} onChange={handleFileUpload} />
            <Button label="New Tab" icon="pi pi-plus" className="p-button-text" onClick={handleNewTab} />
            <Button label="Reset" icon="pi pi-refresh" className="p-button-text" onClick={handleReset} />
            <Button label="Upload" icon="pi pi-upload" className="p-button-text" onClick={() => document.getElementById('queryFileInput')?.click()} />
            <Button label="Run" icon="pi pi-play" className="p-button-primary" onClick={handleRunClick} />
        </div>
    );

    return (
        <Dialog header="Advanced Query" visible={isOpen} className="p-d-flex p-flex-column" contentClassName="p-p-0 p-d-flex p-flex-column" style={{ width: '80vw', height: '80vh' }} modal onHide={onClose} footer={dialogFooter} closable maximizable>
            <TabView
                key={tabs.length}
                activeIndex={activeIndex}
                onTabChange={(e) => {
                    setActiveIndex(e.index);
                }}
                onTabClose={(e) => {
                  handleCloseTab(e.index)
                }}
                renderActiveOnly={false}
                className="p-flex-1"
            >
                {tabs.map((tab, idx) => (
                    <TabPanel
                        key={tab.id}
                        header={
                            <span onDoubleClick={() => handleRenameTab(idx)} style={{ cursor: 'pointer' }}>
                                {tab.title}
                            </span>
                        }
                        closable
                    >
                        <div className="p-flex-1 p-overflow-hidden">
                            <Editor height="45vh" theme="vs-dark" defaultLanguage="sql" language="sql" value={tab.content} onChange={handleContentChange} onMount={handleEditorMount} options={{ minimap: { enabled: false } }} />
                        </div>
                    </TabPanel>
                ))}
            </TabView>
        </Dialog>
    );
};

export default AdvancedQueryPanel;
