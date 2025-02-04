$(function() {
    "use strict";

// chart 1
var chart1Canvas = document.getElementById('chart1');
if (chart1Canvas) {
    var ctx = chart1Canvas.getContext('2d');
    var myChart = new Chart(ctx, {
        type: 'line',  // Loại biểu đồ là line (biểu đồ đường)
        data: {
            labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"],
            datasets: [{
                label: 'Faces',
                data: [3, 3, 8, 5, 7, 4, 6, 4, 6, 3],
                backgroundColor: 'rgba(255, 255, 255, 0.2)',  // Màu nền cho đường "Faces" với độ trong suốt
                borderColor: 'rgba(255, 255, 255, 1)',  // Màu đường là trắng
                pointRadius: 4,  // Kích thước điểm dữ liệu
                pointBackgroundColor: 'rgba(255, 255, 255, 1)',  // Màu điểm dữ liệu cũng là màu trắng
                borderWidth: 3  // Độ dày của đường
            }, {
                label: 'People',
                data: [7, 5, 14, 7, 12, 6, 10, 6, 11, 5],
                backgroundColor: 'rgba(36, 214, 149, 0.2)',  // Màu nền cho đường "People"
                borderColor: 'rgba(36, 214, 149, 1)',  // Màu đường "People"
                pointRadius: 4,  // Kích thước điểm dữ liệu
                pointBackgroundColor: 'rgba(36, 214, 149, 1)',  // Màu điểm dữ liệu
                borderWidth: 3  // Độ dày đường
            }]
        },
        options: {
            maintainAspectRatio: false,
            legend: {
                display: true,  // Hiển thị chú giải để phân biệt 2 đường
                labels: {
                    fontColor: '#ddd',
                    boxWidth: 40
                }
            },
            tooltips: {
                displayColors: true  // Hiển thị màu sắc của từng dataset trong tooltip
            },
            scales: {
                xAxes: [{
                    ticks: {
                        beginAtZero: true,
                        fontColor: '#ddd'
                    },
                    gridLines: {
                        display: true,
                        color: "rgba(221, 221, 221, 0.08)"
                    }
                }],
                yAxes: [{
                    ticks: {
                        beginAtZero: true,
                        fontColor: '#ddd'
                    },
                    gridLines: {
                        display: true,
                        color: "rgba(221, 221, 221, 0.08)"
                    }
                }]
            }
        }
    });
}


    // chart 2
    var chart2Canvas = document.getElementById('chart2');
    if (chart2Canvas) {
        var ctx = chart2Canvas.getContext('2d');
        var myChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ["People", "Faces", "E-mail", "Other"],
                datasets: [{
                    backgroundColor: [
                        // "#ffffff",
                        "rgba(255, 255, 255, 0.70)",
                        "rgba(255, 255, 255, 0.50)",
                        // "rgba(255, 255, 255, 0.20)"
                    ],
                    data: [9, 7], 
                    borderWidth: [0, 0, 0, 0]
                }]
            },
            options: {
                maintainAspectRatio: false,
                legend: {
                    position: "bottom",
                    display: false,
                    labels: {
                        fontColor: '#ddd',
                        boxWidth: 15
                    }
                },
                tooltips: {
                    displayColors: false
                }
            }
        });
    }
});
