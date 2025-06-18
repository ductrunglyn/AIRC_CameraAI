import React, { useState } from 'react';

// Material UI components
import { Box, TextField, InputAdornment, FormControl, InputLabel, MenuItem, Select } from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';

// Custom components
import GenericButton from './GenericButton';

interface SearchFilterProps {
    onSearch: (searchParams: { keyword: string; category: string; timeRange: string; status: string }) => void;
}

const SearchFilter: React.FC<SearchFilterProps> = ({ onSearch }) => {
    const [keyword, setKeyword] = useState('');
    const [category, setCategory] = useState('');
    const [timeRange, setTimeRange] = useState('');
    const [status, setStatus] = useState('');

    const handleSearch = () => {
        onSearch({
            keyword,
            category,
            timeRange,
            status
        });
    };

    return (
        <Box
            sx={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 2,
                p: 2,
                bgcolor: '#d0e4f4', // Màu nền xanh nhạt
                borderRadius: 1,
                boxShadow: 1,
                alignItems: 'center'
            }}
        >
            {/* Search Input */}
            <strong>Tìm kiếm</strong>
            <TextField
                size="small"
                placeholder="Nhập từ khóa tìm kiếm"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                sx={{
                    flexGrow: 1,
                    minWidth: 200,
                    bgcolor: 'white' // Màu nền trắng
                }}
                InputProps={{
                    startAdornment: (
                        <InputAdornment position="start">
                            <SearchIcon />
                        </InputAdornment>
                    )
                }}
            />
            {/* Advanced Search Controls */}
            <strong>Tìm kiếm nâng cao</strong>
            <div
                style={{
                    display: 'flex',
                    gap: '20px', // Thêm khoảng cách 20px giữa các phần tử
                    flexWrap: 'wrap' // Cho phép các phần tử xuống dòng khi không đủ không gian
                }}
            >
                {/* Category Select */}
                <FormControl sx={{ minWidth: 200, bgcolor: 'white' }} size="small">
                    <InputLabel>Mục ưu tiên</InputLabel>
                    <Select value={category} label="Mục ưu tiên" onChange={(e) => setCategory(e.target.value)}>
                        <MenuItem value="high">Ưu tiên cao</MenuItem>
                        <MenuItem value="medium">Ưu tiên trung bình</MenuItem>
                        <MenuItem value="low">Ưu tiên thấp</MenuItem>
                    </Select>
                </FormControl>

                {/* Time Range Select */}
                <FormControl sx={{ minWidth: 200, bgcolor: 'white' }} size="small">
                    <InputLabel>Thời gian chỉ định</InputLabel>
                    <Select value={timeRange} label="Thời gian chỉ định" onChange={(e) => setTimeRange(e.target.value)}>
                        <MenuItem value="today">Hôm nay</MenuItem>
                        <MenuItem value="week">Tuần này</MenuItem>
                        <MenuItem value="month">Tháng này</MenuItem>
                    </Select>
                </FormControl>

                {/* Status Select */}
                <FormControl sx={{ minWidth: 200, bgcolor: 'white' }} size="small">
                    <InputLabel>Trạng thái</InputLabel>
                    <Select value={status} label="Trạng thái" onChange={(e) => setStatus(e.target.value)}>
                        <MenuItem value="active">Đang hoạt động</MenuItem>
                        <MenuItem value="pending">Đang chờ</MenuItem>
                        <MenuItem value="completed">Đã hoàn thành</MenuItem>
                    </Select>
                </FormControl>
            </div>

            {/* Apply Button */}
            <GenericButton onClick={handleSearch}>Áp dụng</GenericButton>
        </Box>
    );
};

export default SearchFilter;
