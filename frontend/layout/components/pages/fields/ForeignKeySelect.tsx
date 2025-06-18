import { AutoComplete } from 'primereact/autocomplete';
import { useEffect, useState } from 'react';
import { useForeignKeyDropdown } from '../../../hooks/useForeignKeyDropdown';
import { formatMatchPreview } from '../../../utils/highlightUtils';

export function ForeignKeySelect({
    value,
    onChange,
    onSelect,
    endpoint,
    displayField,
    onKeyDown,
    placeholder
}: {
    value: string | undefined;
    onChange: (id: string | undefined) => void;
    onSelect?: () => void; // optional callback for when an option is selected
    endpoint: string; // e.g. 'positions'
    displayField: string; // e.g. 'position_display'
    onKeyDown?: (e: React.KeyboardEvent) => void;
    placeholder?: string;
}) {
    const { data } = useForeignKeyDropdown(endpoint, displayField);
    const [filtered, setFiltered] = useState<{ label: string; value: string }[]>([]);
    const [input, setInput] = useState<string>(''); // raw user input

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
            onBlur={validateInput}
            onKeyDown={onKeyDown}
            itemTemplate={(item) => <span dangerouslySetInnerHTML={{ __html: item.label }} />}
        />
    );
}
