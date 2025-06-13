import { AutoComplete } from 'primereact/autocomplete';
import { useEffect, useState } from 'react';
import { fetchDropdownMap } from '../../utils/foreignKeyUtils';
import { t } from 'i18next';

export function ForeignKeySelect({
    value,
    onChange,
    onSelect,
    endpoint,
    displayField,
    onKeyDown,
    placeholder = t('Select...')
}: {
    value: string | undefined;
    onChange: (id: string | undefined) => void;
    onSelect?: () => void; // optional callback for when an option is selected
    endpoint: string; // e.g. 'positions'
    displayField: string; // e.g. 'position_display'
    onKeyDown?: (e: React.KeyboardEvent) => void;
    placeholder?: string;
}) {
    const [options, setOptions] = useState<{ label: string; value: string }[]>([]);
    const [filtered, setFiltered] = useState<{ label: string; value: string }[]>([]);
    const [input, setInput] = useState<string>(''); // raw user input

    useEffect(() => {
        fetchDropdownMap(endpoint, displayField).then((map) => {
            const optionList = Object.entries(map).map(([id, label]) => ({ value: id, label }));
            setOptions(optionList);
            const selected = optionList.find((o) => o.value === value);
            setInput(selected?.label || '');
        });
    }, [endpoint, displayField, value]);

    const handleFilter = (e: { query: string }) => {
        setFiltered(options.filter((o) => o.label.toLowerCase().includes(e.query.toLowerCase())));
    };

    const validateInput = () => {
        const match = options.find((o) => o.label === input);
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
        />
    );
}
