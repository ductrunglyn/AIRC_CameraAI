import React, { useState, useEffect } from 'react';
import { Box, Checkbox, FormControlLabel, Typography, List, ListItem, ListItemIcon, ListItemText } from '@mui/material';
import { InputText } from 'primereact/inputtext';
import { Button } from 'primereact/button';
import { GetTestLists } from '@/app/api/TestListApi';
interface TransferComponentProps {
    onDataChange: (sourceData: any[], targetData: any[]) => void;
}

const TransferComponent: React.FC<TransferComponentProps> = ({ onDataChange }) => {
    const [sourceData, setSourceData] = useState<{ key: string; title: string; selected: boolean }[]>([]);
    const [targetData, setTargetData] = useState<{ key: string; title: string; selected: boolean }[]>([]);
    const [searchSource, setSearchSource] = useState('');
    const [searchTarget, setSearchTarget] = useState('');
    const [rows, setRows] = useState(10);
    const [page, setPage] = useState(1);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const result = await GetTestLists(page, rows);
                if (result.success) {
                    const data = result.data.map((item: any) => ({
                        key: item._id,
                        title: item.test_list_name,
                        selected: false
                    }));
                    setSourceData(data);
                }
            } catch (error) {
                console.error('Fetch error:', error);
            }
        };
        fetchData();
    }, []);

    useEffect(() => {
        onDataChange(sourceData, targetData); // Truyền dữ liệu khi có thay đổi
    }, [sourceData, targetData, onDataChange]);

    const handleTransfer = (isToTarget: boolean) => {
        if (isToTarget) {
            const selectedItems = sourceData.filter((item) => item.selected);
            setTargetData([...targetData, ...selectedItems]);
            setSourceData(sourceData.filter((item) => !item.selected));
        } else {
            const selectedItems = targetData.filter((item) => item.selected);
            setSourceData([...sourceData, ...selectedItems]);
            setTargetData(targetData.filter((item) => !item.selected));
        }
    };

    const handleSelectAll = (list: any[], setList: React.Dispatch<React.SetStateAction<any[]>>, checked: boolean) => {
        setList(list.map((item) => ({ ...item, selected: checked })));
    };

    const handleCheckboxChange = (list: any[], setList: React.Dispatch<React.SetStateAction<any[]>>, key: string, checked: boolean) => {
        setList(list.map((item) => (item.key === key ? { ...item, selected: checked } : item)));
    };

    const filteredSourceData = sourceData.filter((item) => item.title.toLowerCase().includes(searchSource.toLowerCase()));
    const filteredTargetData = targetData.filter((item) => item.title.toLowerCase().includes(searchTarget.toLowerCase()));

    return (
        <Box display="flex" gap={5} sx={{ padding: '24px', background: '#fff', borderRadius: '8px', width: '90%', color: '#4b5563' }}>
            {/* Source List */}
            <Box flex={1} sx={{ minWidth: '400px', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '16px', background: '#fff' }}>
                <Typography variant="h6" sx={{ marginBottom: '16px', fontWeight: 600, color: '#4b5563', backgroundColor: '#e6f7ff', padding: '8px', textAlign: 'center' }}>
                    Dịch vụ
                </Typography>
                <InputText placeholder="Tìm kiếm" value={searchSource} onChange={(e) => setSearchSource(e.target.value)} className="w-full mb-3 p-2" />
                <FormControlLabel
                    control={
                        <Checkbox
                            sx={{
                                color: '#6366F1',
                                '&.Mui-checked': {
                                    color: '#6366F1'
                                }
                            }}
                            onChange={(e) => handleSelectAll(sourceData, setSourceData, e.target.checked)}
                        />
                    }
                    label={<Typography sx={{ fontSize: '14px' }}>Tất cả</Typography>}
                />
                <List sx={{ maxHeight: 300, overflowY: 'auto', border: '1px solid #e0e0e0', borderRadius: '4px' }}>
                    {filteredSourceData.map((item) => (
                        <ListItem key={item.key} dense>
                            <ListItemIcon>
                                <Checkbox
                                    sx={{
                                        color: '#6366F1',
                                        '&.Mui-checked': {
                                            color: '#6366F1'
                                        }
                                    }}
                                    checked={item.selected}
                                    onChange={(e) => handleCheckboxChange(sourceData, setSourceData, item.key, e.target.checked)}
                                />
                            </ListItemIcon>
                            <ListItemText
                                primary={item.title}
                                primaryTypographyProps={{
                                    sx: {
                                        fontSize: '16px', // Đặt cỡ chữ lớn hơn, ví dụ: 16px
                                        fontFamily: 'Inter var, sans-serif', // Giữ font chữ hiện tại
                                        color: '#4b5563'
                                    }
                                }}
                            />
                        </ListItem>
                    ))}
                </List>
            </Box>

            {/* Buttons */}
            <Box display="flex" flexDirection="column" justifyContent="center" gap={2}>
                <Button onClick={() => handleTransfer(true)}>→</Button>
                <Button severity="secondary" onClick={() => handleTransfer(false)}>
                    ←
                </Button>
            </Box>

            {/* Target List */}
            <Box flex={1} sx={{ minWidth: '400px', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '16px', background: '#fff' }}>
                <Typography variant="h6" sx={{ marginBottom: '16px', fontWeight: 600, color: '#4b5563', backgroundColor: '#e6f7ff', padding: '8px', textAlign: 'center' }}>
                    Dịch vụ được chọn
                </Typography>
                <InputText placeholder="Tìm kiếm" value={searchTarget} onChange={(e) => setSearchTarget(e.target.value)} className="w-full mb-3 p-2" />
                <FormControlLabel
                    control={
                        <Checkbox
                            sx={{
                                color: '#6366F1',
                                '&.Mui-checked': {
                                    color: '#6366F1'
                                }
                            }}
                            onChange={(e) => handleSelectAll(targetData, setTargetData, e.target.checked)}
                        />
                    }
                    label={<Typography sx={{ fontSize: '14px' }}>Tất cả</Typography>}
                />
                <List sx={{ maxHeight: 300, overflowY: 'auto', border: '1px solid #e0e0e0', borderRadius: '4px' }}>
                    {filteredTargetData.map((item) => (
                        <ListItem key={item.key} dense>
                            <ListItemIcon>
                                <Checkbox
                                    sx={{
                                        color: '#6366F1',
                                        '&.Mui-checked': {
                                            color: '#6366F1'
                                        }
                                    }}
                                    checked={item.selected}
                                    onChange={(e) => handleCheckboxChange(targetData, setTargetData, item.key, e.target.checked)}
                                />
                            </ListItemIcon>
                            <ListItemText
                                primary={item.title}
                                primaryTypographyProps={{
                                    sx: {
                                        fontSize: '16px', // Đặt cỡ chữ lớn hơn, ví dụ: 16px
                                        fontFamily: 'Inter var, sans-serif', // Giữ font chữ hiện tại
                                        color: '#4b5563'
                                    }
                                }}
                            />
                        </ListItem>
                    ))}
                </List>
            </Box>
        </Box>
    );
};

export default TransferComponent;
