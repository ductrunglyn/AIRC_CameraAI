import { AutoComplete } from 'primereact/autocomplete';
import { useEffect, useState, useRef } from 'react';
import { useForeignKeyDropdown } from '../../../hooks/useForeignKeyDropdown';
import { formatMatchPreview } from '../../../utils/highlightUtils';

export function ForeignKeySelect({
    value,
    onChange,
    onSelect,
    onClear,
    endpoint,
    displayField,
    onKeyDown,
    placeholder,
    className
}: {
    value: string | undefined;
    onChange: (id: string | undefined) => void;
    onSelect?: () => void; // optional callback for when an option is selected
    onClear?: () => void; // optional callback for when the input is cleared
    endpoint: string; // e.g. 'positions'
    displayField: string; // e.g. 'position_display'
    onKeyDown?: (e: React.KeyboardEvent) => void;
    placeholder?: string;
    className?: string;
}) {
    const { data } = useForeignKeyDropdown(endpoint, displayField);
    const [filtered, setFiltered] = useState<{ label: string; value: string }[]>([]);
    const [input, setInput] = useState<string>(''); // raw user input
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (data && data.options) {
            const selected = data.options.find((o) => o.value === value);
            setInput(selected?.label || '');
        }
    }, [data, value]);

    const handleFilter = (e: { query: string }) => {
        const keyword = e.query.trim();
        const filteredList = (data?.options || [])
            .filter((o) => o.label.toLowerCase().includes(keyword.toLowerCase()))
            .map((o) => ({
                ...o,
                label: formatMatchPreview(o.label, keyword)
            }));
        setFiltered(filteredList);
    };

    const validateInput = () => {
        const match = data?.options?.find((o) => o.label === input);
        if (match) {
            onChange(match.value);
        } else {
            onChange(undefined); // or show error
            setInput('');
        }
    };

    return (
        <div className="relative w-full">
            <AutoComplete
                value={input}
                suggestions={filtered}
                completeMethod={handleFilter}
                field="label"
                onChange={(e) => {
                    setInput(e.value);
                }}
                onSelect={(e) => {
                    onSelect?.();
                    setInput(e.value.label);
                    onChange(e.value.value);
                }}
                dropdown
                forceSelection
                placeholder={placeholder}
                inputRef={inputRef}
                onBlur={validateInput}
                onKeyDown={onKeyDown}
                itemTemplate={(item) => <span dangerouslySetInnerHTML={{ __html: item.label }} />}
                className={`${className || ''}`}
            />
            {input && inputRef.current && (
                <button
                    type="button"
                    className="absolute text-gray-500 hover:text-black"
                    style={{
                        top: inputRef.current.offsetTop + inputRef.current.offsetHeight / 2 - 8,
                        left: inputRef.current.offsetLeft + inputRef.current.offsetWidth - 24,
                        transform: 'translateX(-50%)',
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        zIndex: 10
                    }}
                    onClick={() => {
                        setInput('');
                        onChange('');
                        onClear?.();
                    }}
                >
                    <i className="pi pi-times text-sm" />
                </button>
            )}
        </div>
    );
}
