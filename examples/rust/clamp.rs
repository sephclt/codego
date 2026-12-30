fn clamp(value: i32, limit: i32) -> i32 {
    if value > limit {
        return limit;
    }
    value
}
