import { Types } from "mongoose";

export interface ITcpClientParameters {
    ip_address: string;
    port: number;
}

export interface ITcpServerParameters {
    ip_address: string;
    port: number;
}

export interface ISerialParameters {
    port: string;
    baud_rate: number;
    parity: number;
    data_bits: number;
    stop_bits: number;
}

export interface ITechnicalLink {
    tcp_client?: ITcpClientParameters;
    tcp_server?: ITcpServerParameters;
    serial?: ISerialParameters;
}

export interface IDevice {
    device_protocol: string;
    device_name: string;
    device_type?: string;
    supplier?: string;
    device_code: string;
    ip_device?: string;
    status: string;
    createdAt: Date;
    updatedAt: Date;
    createdBy?: Types.ObjectId;
    updatedBy?: Types.ObjectId;
    technical_link: ITechnicalLink;
    sample_type_id: Types.ObjectId;
    workstation: Types.ObjectId;
}