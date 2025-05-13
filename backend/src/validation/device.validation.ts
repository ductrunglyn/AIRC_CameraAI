import { Types } from "mongoose";
import { object, string, TypeOf, date, boolean, number } from "zod";

export const CreateDeviceSchema = object({
    device_code: string({ required_error: "Device code is required" }),
    device_protocol: string({ required_error: "Device protocol is required" }),
    device_name: string({ required_error: "Device name is required" }),
    device_type: string().optional(),
    supplier: string().optional(),
    ip_device: string().optional(),
    // status: boolean({ required_error: "Status is required" }),
    technical_link: object({
        tcp_client: object({
            ip_address: string({ required_error: "IP address is required" }),
            port: number({ required_error: "Port is required" }),
        }).optional(),
        tcp_server: object({
            ip_address: string({ required_error: "IP address is required" }),
            port: number({ required_error: "Port is required" }),
        }).optional(),
        serial: object({
            port: string({ required_error: "Port is required" }),
            baud_rate: number({ required_error: "Baud rate is required" }),
            parity: number({ required_error: "Parity is required" }),
            data_bits: number({ required_error: "Data bits is required" }),
            stop_bits: number({ required_error: "Stop bits is required" }),
        }).optional(),
    }).refine((data) => data.tcp_client || data.tcp_server || data.serial, {
        message:
            "At least one of tcp_client, tcp_server, or serial is required",
        path: ["technical_link"], // Chỉ định lỗi xảy ra ở đâu
    }),
    sample_type_id: string({
        required_error: "Sample type code is required",
    }).refine((val) => Types.ObjectId.isValid(val), {
        message: "Invalid sample type ID",
    }),
    workstation: string({ required_error: "Workstation is required" }).refine(
        (val) => Types.ObjectId.isValid(val),
        { message: "Invalid workstation ID" }
    ),
});

export const DeviceTestSchema = object({
    device_name: CreateDeviceSchema.shape.device_name,
    technical_link: CreateDeviceSchema.shape.technical_link,
    workstation: CreateDeviceSchema.shape.workstation,
});

export const UpdateDeviceSchema = CreateDeviceSchema.partial();
