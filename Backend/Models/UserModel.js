import mongoose from "mongoose"

const userSchema=new mongoose.Schema({
    name:{
        type:String,
        required:true
    },
    email:{
        type:String,
        required:true,
        unique: true,
        lowercase: true,
        trim: true,
    },
    password:{
        type:String,
        required:true
    },
    mobile:{
        type:Number,
        required:false
    },
    address: {
        type: String,
        required: false,
        trim: true,
        default: ""
    },
    
    role:{
        type:String,
        enum: ["user", "admin", "deliveryBoy", "storeManager", "picker", "darkStoreManager", "darkStoreEmployee"],
        default:"user"
    },
    status:{
        type:String,
        enum: ["active", "inactive", "banned", "pendingApproval"],
        default:"active"
    },
    authProvider: {
    type: String,
    enum: ["manual", "google"],
    default: "manual",
  },
  storeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "store",
    default: null,
  },
  shiftActive: {
    type: Boolean,
    default: false,
  },
  activeOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "order",
    default: null,
  },
  cartData: {
      type: Object,
      default: {}, // so new users start with empty cart
    },
  totalEarnings: {
    type: Number,
    default: 0,
  },
  totalDeliveries: {
    type: Number,
    default: 0,
  },
},{timestamps:true});

const UserModel=mongoose.model("user",userSchema);
export default UserModel;