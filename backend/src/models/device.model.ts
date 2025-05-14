import { Schema, model } from "mongoose";
import {
  IDevice,
  ITechnicalLink,
  ITcpClientParameters,
  ITcpServerParameters,
  ISerialParameters,
} from "../interfaces/device.interface";
import { DeviceStatus } from "../enums/device.enum";

const tcpClientParametersSchema = new Schema<ITcpClientParameters>(
  {
    ip_address: {
      type: String,
      required: [true, "IP address is required"],
      // unique: true,
    },
    port: {
      type: Number,
      required: [true, "Port is required"],
    },
  },
  { _id: false }
);

const tcpServerParametersSchema = new Schema<ITcpServerParameters>(
  {
    ip_address: {
      type: String,
      required: [true, "IP address is required"],
      // unique: true,
    },
    port: {
      type: Number,
      required: [true, "Port is required"],
    },
  },
  { _id: false }
);

const serialParametersSchema = new Schema<ISerialParameters>(
  {
    port: {
      type: String,
      required: [true, "Port is required"],
    },
    baud_rate: {
      type: Number,
      required: [true, "Baud rate is required"],
    },
    parity: {
      type: Number,
      required: [true, "Parity is required"],
    },
    data_bits: {
      type: Number,
      required: [true, "Data bits is required"],
    },
    stop_bits: {
      type: Number,
      required: [true, "Stop bits is required"],
    },
  },
  { _id: false }
);

const technicalLinkSchema = new Schema<ITechnicalLink>(
  {
    tcp_client: tcpClientParametersSchema,
    tcp_server: tcpServerParametersSchema,
    serial: serialParametersSchema,
  },
  { _id: false }
);

const deviceSchema = new Schema<IDevice>(
  {
    device_protocol: {
      type: String,
      required: [true, "Device protocol is required"],
    },
    device_name: {
      type: String,
      required: [true, "Device name is required"],
      unique: true,
    },
    device_type: {
      type: String,
      default: null,
    },
    supplier: {
      type: String,
      default: null,
    },
    device_code: {
      type: String,
      required: [true, "Device code is required"],
      unique: true,
    },
    ip_device: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(DeviceStatus),
      default: DeviceStatus.NOT_CHECKED,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    technical_link: technicalLinkSchema,
    sample_type_id: {
      type: Schema.Types.ObjectId,
      ref: "SampleType",
      required: [true, "Sample type is required"],
    },
    workstation: {
      type: Schema.Types.ObjectId,
      ref: "Workstation",
      required: [true, "Workstation is required"],
    },
  },
  { timestamps: true }
);

export const DeviceModel = model<IDevice>("Device", deviceSchema);