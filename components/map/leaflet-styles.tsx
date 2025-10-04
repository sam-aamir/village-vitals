"use client"
import 'leaflet/dist/leaflet.css'
import React from 'react'

export default function LeafletStyles() {
	// Inject a tiny style tweak to ensure map controls remain clickable above surrounding UI
	return (
		<style jsx global>{`
			.leaflet-container { z-index: 0; outline: none; }
			.leaflet-control { z-index: 1000; }
		`}</style>
	)
}
