package bounds

func Clamp(value, limit int) int {
	if value > limit {
		return limit
	}
	return value
}
