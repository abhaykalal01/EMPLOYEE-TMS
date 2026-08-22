import mongoose from "mongoose";

// Generic named sequence counter (e.g. { _id: "task", seq: 42 }).
const counterSchema = new mongoose.Schema({
    _id: {
        type: String,
        required: true,
    },

    seq: {
        type: Number,
        required: true,
        default: 0,
    },
});

// Atomic increment — safe under concurrent creates.
counterSchema.statics.nextSequence = async function (name) {
    const counter = await this.findOneAndUpdate(
        { _id: name },
        { $inc: { seq: 1 } },
        { new: true, upsert: true }
    );

    return counter.seq;
};

export default
    mongoose.models.Counter ||
    mongoose.model(
        "Counter",
        counterSchema
    );
